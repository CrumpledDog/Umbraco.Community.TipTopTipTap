// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { Image } from '@tiptap/extension-image';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { UndoRedo } from '@tiptap/extensions';
import {
    INVISIBLE_MEDIA_STORAGE_NAME,
    InvisibleMediaNotice,
    type InvisibleMediaStorage,
} from './invisible-media-notice.extension.js';

const UDI = 'umb://media/99999999-aaaa-bbbb-cccc-000000000001';

// The same attributes Umbraco's own image node adds to TipTap's Image.
const UmbImage = Image.extend({
    addAttributes() {
        return {
            ...this.parent?.(),
            width: { default: null },
            height: { default: null },
            'data-udi': { default: null },
        };
    },
});

const editors: Array<Editor> = [];

async function createEditor(content: string, editable = true) {
    const updates: Array<string> = [];
    const editor = new Editor({
        element: document.createElement('div'),
        editable,
        extensions: [Document, Paragraph, Text, UndoRedo, UmbImage.configure({ inline: true }), InvisibleMediaNotice],
        content,
        onUpdate: ({ editor }) => updates.push(editor.getHTML()),
    });
    editors.push(editor);
    // TipTap emits `create` on the next tick.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const storage = (editor.storage as unknown as Record<string, InvisibleMediaStorage>)[INVISIBLE_MEDIA_STORAGE_NAME];
    return { editor, storage, updates };
}

afterEach(() => {
    editors.splice(0).forEach((editor) => editor.destroy());
});

describe('InvisibleMediaNotice', () => {
    describe('on load', () => {
        it('reports nothing for clean content', async () => {
            const { storage } = await createEditor(
                `<p>Hello<img src="/media/a.jpg" data-udi="${UDI}" width="500" height="300"></p>`,
            );
            expect(storage.phase).toBe('clean');
            expect(storage.result.total).toBe(0);
        });

        it('finds an image the editor discarded, which is no longer in the document', async () => {
            const { editor, storage } = await createEditor(`<p>Hello<img data-udi="${UDI}" style="width:0px;height:0px"></p>`);
            expect(editor.getHTML()).toBe('<p>Hello</p>');
            expect(storage.phase).toBe('found');
            expect(storage.result.counts.dropped).toBe(1);
        });

        it('does not change the document or fire an update by itself', async () => {
            const { updates } = await createEditor('<p>Hello<img></p>');
            expect(updates).toEqual([]);
        });

        it('tells subscribers once the content has been scanned, and stops after unsubscribing', async () => {
            // Created without waiting, so the subscription is in place before `create` fires.
            const editor = new Editor({
                element: document.createElement('div'),
                extensions: [Document, Paragraph, Text, UmbImage, InvisibleMediaNotice],
                content: '<p>a<img></p>',
            });
            editors.push(editor);
            const storage = (editor.storage as unknown as Record<string, InvisibleMediaStorage>)[
                INVISIBLE_MEDIA_STORAGE_NAME
            ];
            let calls = 0;
            const unsubscribe = storage.subscribe(() => calls++);
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(calls).toBe(1);

            unsubscribe();
            storage.cleanUp();
            expect(calls).toBe(1);
        });
    });

    describe('clean up', () => {
        it('saves the clean markup when the invisible image was already discarded on load', async () => {
            const { editor, storage, updates } = await createEditor(`<p>Hello<img data-udi="${UDI}"></p><p>World</p>`);

            storage.cleanUp();

            expect(updates.length).toBeGreaterThan(0);
            // Whatever Umbraco read last is what gets saved.
            expect(updates[updates.length - 1]).toBe('<p>Hello</p><p>World</p>');
            expect(editor.getHTML()).toBe('<p>Hello</p><p>World</p>');
            expect(storage.phase).toBe('cleaned');
        });

        it('leaves no trace in the undo history when it only had to force the save', async () => {
            const { editor, storage } = await createEditor('<p>Hello<img></p>');
            storage.cleanUp();
            expect(editor.can().undo()).toBe(false);
        });

        it('removes a zero-size image that the editor kept', async () => {
            const { editor, storage, updates } = await createEditor(
                `<p>Hello</p><p><img src="/media/a.jpg" data-udi="${UDI}" width="0" height="0"></p><p>World</p>`,
            );
            expect(editor.getHTML()).toContain('<img');

            storage.cleanUp();

            // The paragraph that held only the image goes with it.
            expect(editor.getHTML()).toBe('<p>Hello</p><p>World</p>');
            expect(updates[updates.length - 1]).toBe('<p>Hello</p><p>World</p>');
            expect(storage.phase).toBe('cleaned');
        });

        it('removes a broken picture (empty src) but keeps the text around it', async () => {
            const { editor, storage } = await createEditor(`<p>Before <img src="" data-udi="${UDI}"> after</p>`);
            storage.cleanUp();
            expect(editor.getHTML()).toBe('<p>Before  after</p>');
        });

        it('keeps the paragraph when the image shares it with text', async () => {
            const { editor, storage } = await createEditor('<p>Text<img src="/media/a.jpg" width="0" height="0"></p>');
            storage.cleanUp();
            expect(editor.getHTML()).toBe('<p>Text</p>');
        });

        it('never leaves the document without a block', async () => {
            const { editor, storage } = await createEditor('<p><img src="/media/a.jpg" width="0" height="0"></p>');
            storage.cleanUp();
            expect(editor.getHTML()).toBe('<p></p>');
            expect(editor.state.doc.childCount).toBe(1);
        });

        it('removes several broken images at once', async () => {
            const { editor, storage } = await createEditor(
                [
                    '<p>One</p>',
                    '<p><img src="/media/a.jpg" width="0" height="0"></p>',
                    `<p>Two<img src="" data-udi="${UDI}"></p>`,
                    '<p><img src="/media/b.jpg" height="0"></p>',
                    '<p>Three</p>',
                ].join(''),
            );
            storage.cleanUp();
            expect(editor.getHTML()).toBe('<p>One</p><p>Two</p><p>Three</p>');
        });

        it('does not remove an image that is visible and working, even without a data-udi', async () => {
            const { editor, storage } = await createEditor(
                `<p>Hello<img src="/media/a.jpg" width="500" height="300"></p><p>x<img src="/media/b.jpg" width="0" height="0"></p>`,
            );
            storage.cleanUp();
            expect(editor.getHTML()).toContain('src="/media/a.jpg"');
            expect(editor.getHTML()).not.toContain('/media/b.jpg');
        });

        it('does nothing when the only finding is advice (a media image with no data-udi)', async () => {
            const { editor, storage, updates } = await createEditor(
                '<p>Hello<img src="/media/a.jpg" width="500" height="300"></p>',
            );
            const before = editor.getHTML();

            expect(storage.phase).toBe('found');
            storage.cleanUp();

            expect(editor.getHTML()).toBe(before);
            expect(updates).toEqual([]);
            expect(storage.phase).toBe('found');
        });

        it('does nothing when the editor is read-only', async () => {
            const { editor, storage, updates } = await createEditor('<p>Hello<img></p>', false);
            storage.cleanUp();
            expect(updates).toEqual([]);
            expect(storage.phase).toBe('found');
            expect(editor.getHTML()).toBe('<p>Hello</p>');
        });

        it('only runs once', async () => {
            const { storage, updates } = await createEditor('<p>Hello<img></p>');
            storage.cleanUp();
            const afterFirst = updates.length;
            storage.cleanUp();
            expect(updates.length).toBe(afterFirst);
        });

        it('tells subscribers the phase changed', async () => {
            const { storage } = await createEditor('<p>Hello<img></p>');
            let calls = 0;
            storage.subscribe(() => calls++);
            storage.cleanUp();
            expect(calls).toBe(1);
            expect(storage.phase).toBe('cleaned');
        });
    });
});
