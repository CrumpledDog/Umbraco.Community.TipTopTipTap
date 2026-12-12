import { Extension, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
    classifyImage,
    detectInvisibleMedia,
    type InvisibleMediaKind,
    type InvisibleMediaResult,
} from './invisible-media.detect.js';

/**
 * - `clean`: nothing to report, the notice stays hidden.
 * - `found`: problem media was found when the editor loaded.
 * - `cleaned`: the editor chose Clean up; the property is changed and needs saving.
 */
export type InvisibleMediaPhase = 'clean' | 'found' | 'cleaned';

export const INVISIBLE_MEDIA_STORAGE_NAME = 'invisibleMediaNotice';

export interface InvisibleMediaStorage {
    result: InvisibleMediaResult;
    phase: InvisibleMediaPhase;
    /** Subscribe to state changes. Returns an unsubscribe function. */
    subscribe(listener: () => void): () => void;
    /** Removes what can safely be removed and makes the property save the clean markup. */
    cleanUp(): void;
}

/** Kinds Clean up is allowed to act on. `noUdi` images are visible and working, so they are advice only. */
const CLEANABLE_KINDS: ReadonlyArray<InvisibleMediaKind> = ['dropped', 'noPicture', 'zeroSize'];

export function isCleanable(result: InvisibleMediaResult): boolean {
    return CLEANABLE_KINDS.some((kind) => result.counts[kind] > 0);
}

function imageElementFromAttributes(attrs: Record<string, unknown>): HTMLImageElement {
    const img = document.createElement('img');
    for (const [name, value] of Object.entries(attrs)) {
        if (typeof value === 'string' || typeof value === 'number') {
            img.setAttribute(name, String(value));
        }
    }
    return img;
}

/**
 * Removes image nodes that are broken or invisible. A paragraph left holding nothing but a removed
 * image is removed with it, so no empty paragraph is left behind. Returns the number removed.
 */
function removeBrokenImages(editor: Editor): number {
    const { doc, tr } = editor.state;

    const imageRanges: Array<{ from: number; to: number }> = [];
    doc.descendants((node: ProseMirrorNode, pos: number) => {
        if (node.type.name !== 'image') return;
        const kind = classifyImage(imageElementFromAttributes(node.attrs));
        if (kind && CLEANABLE_KINDS.includes(kind)) {
            imageRanges.push({ from: pos, to: pos + node.nodeSize });
        }
    });
    if (!imageRanges.length) return 0;

    // Count top-level blocks that would remain, so the document never ends up with none.
    let blocksLeft = doc.childCount;
    const ranges = imageRanges.map((range) => {
        const $from = doc.resolve(range.from);
        const holdsOnlyThisImage =
            $from.depth === 1 && $from.parent.type.name === 'paragraph' && $from.parent.childCount === 1;
        if (holdsOnlyThisImage && blocksLeft > 1) {
            blocksLeft--;
            return { from: $from.before(1), to: $from.after(1) };
        }
        return range;
    });

    // Delete from the end of the document so earlier positions stay valid.
    for (const range of ranges.sort((a, b) => b.from - a.from)) {
        tr.delete(range.from, range.to);
    }
    editor.view.dispatch(tr);
    return imageRanges.length;
}

/**
 * Makes the property register a change when nothing in the document changed (the usual case: the
 * invisible image was already discarded on load, so the editor's HTML is clean but the stored value
 * is not).
 *
 * TipTap skips its `update` event when a transaction leaves the document equal to what it was, so a
 * single "change it and change it back" transaction is silently ignored and Umbraco never hears
 * about it. Two separate dispatches each really change the document, so each one fires `update`;
 * Umbraco takes `editor.getHTML()` on every update, so the value it ends up with is the clean one.
 * Neither step is added to the undo history.
 */
function forceSave(editor: Editor): void {
    let textPosition: number | null = null;
    editor.state.doc.descendants((node: ProseMirrorNode, pos: number) => {
        if (textPosition !== null) return false;
        if (node.isTextblock) {
            textPosition = pos + 1;
            return false;
        }
        return true;
    });
    if (textPosition === null) return;

    const marker = '​';
    editor.view.dispatch(editor.state.tr.insertText(marker, textPosition).setMeta('addToHistory', false));
    editor.view.dispatch(
        editor.state.tr.delete(textPosition, textPosition + marker.length).setMeta('addToHistory', false),
    );
}

/**
 * TipTap copies the object returned from `addStorage` into its own, so none of this state may be
 * held in a closure over the original: it is read and written through `this`, which is always the
 * copy that `editor.storage` returns. Only the listener set, which is shared by reference, is closed over.
 */
type InternalStorage = InvisibleMediaStorage & {
    editor?: Editor;
    notify(): void;
};

/**
 * Tells the person editing when rich text contains media the editor hid or cannot show, and lets them
 * fix it. Opt-in per data type, like Office Paste Cleanup. The notice itself is shown by the
 * companion status bar item, which reads this extension's storage.
 */
export const InvisibleMediaNotice = Extension.create<Record<string, never>, InvisibleMediaStorage>({
    name: INVISIBLE_MEDIA_STORAGE_NAME,

    addStorage() {
        const listeners = new Set<() => void>();

        const storage: InternalStorage = {
            result: detectInvisibleMedia(null),
            phase: 'clean',
            editor: undefined,
            notify() {
                listeners.forEach((listener) => listener());
            },
            subscribe(listener) {
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
            cleanUp(this: InternalStorage) {
                const editor = this.editor;
                if (!editor?.isEditable || this.phase !== 'found' || !isCleanable(this.result)) return;

                const removed = removeBrokenImages(editor);
                // Removing an image is itself a change, and the HTML it produces already lacks the images
                // discarded on load. When there was nothing to remove the document is unchanged, so a
                // change has to be forced for the clean markup to be saved.
                if (removed === 0) forceSave(editor);

                this.phase = 'cleaned';
                this.notify();
            },
        };
        return storage;
    },

    onCreate() {
        // The markup the editor was created from, which still holds the images it discarded.
        const content = this.editor.options.content;
        const storage = this.storage as InternalStorage;
        storage.editor = this.editor;
        storage.result = detectInvisibleMedia(typeof content === 'string' ? content : null);
        storage.phase = storage.result.total > 0 ? 'found' : 'clean';
        storage.notify();
    },
});
