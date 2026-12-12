import type { Editor } from '@tiptap/core';
import { css, customElement, html, nothing, property, state } from '@umbraco-cms/backoffice/external/lit';
import { UmbLitElement } from '@umbraco-cms/backoffice/lit-element';
import { UmbLocalizationController } from '@umbraco-cms/backoffice/localization-api';
import type { InvisibleMediaKind } from './invisible-media.detect.js';
import {
    INVISIBLE_MEDIA_STORAGE_NAME,
    isCleanable,
    type InvisibleMediaStorage,
} from './invisible-media-notice.extension.js';
import type { InvisibleMediaLocalizationSet } from './invisible-media-notice.localization.js';

const DETAIL_ORDER: ReadonlyArray<InvisibleMediaKind> = ['dropped', 'noPicture', 'zeroSize', 'noUdi'];

/**
 * Status bar item for the invisible media notice. It shows nothing unless the editor found media it
 * hid or cannot show when the page loaded. It has to be added to the data type's status bar layout,
 * as well as the extension being enabled, because Umbraco only renders status bar items listed there.
 */
@customElement('umb-tip-top-tip-tap-invisible-media-statusbar')
export class UmbTipTopTipTapInvisibleMediaStatusbarElement extends UmbLitElement {
    readonly #t = new UmbLocalizationController<InvisibleMediaLocalizationSet>(this);
    #unsubscribe?: () => void;

    @property({ attribute: false })
    public editor?: Editor;

    @state()
    private _revision = 0;

    private get _storage(): InvisibleMediaStorage | undefined {
        const storage = this.editor?.storage as unknown as Record<string, InvisibleMediaStorage | undefined> | undefined;
        return storage?.[INVISIBLE_MEDIA_STORAGE_NAME];
    }

    override connectedCallback() {
        super.connectedCallback();
        this.#unsubscribe = this._storage?.subscribe(() => this._revision++);
        // The editor may have finished creating before this element connected.
        this._revision++;
    }

    override disconnectedCallback() {
        super.disconnectedCallback();
        this.#unsubscribe?.();
        this.#unsubscribe = undefined;
    }

    #cleanUp() {
        this._storage?.cleanUp();
    }

    override render() {
        const storage = this._storage;
        if (!storage || storage.phase === 'clean') return nothing;

        if (storage.phase === 'cleaned') {
            return html`<span class="notice done" role="status">
                <uui-icon name="icon-check"></uui-icon>${this.#t.term('tipTopTipTap_cleaned')}
            </span>`;
        }

        const { counts, total } = storage.result;
        const canClean = isCleanable(storage.result) && !!this.editor?.isEditable;

        return html`
            <span class="notice" role="status">
                <uui-icon name="icon-alert"></uui-icon>${this.#t.term('tipTopTipTap_summary', total)}
            </span>
            <uui-button
                compact
                look="secondary"
                label=${this.#t.term('tipTopTipTap_details')}
                popovertarget="details"></uui-button>
            ${canClean
                ? html`<uui-button
                      compact
                      look="primary"
                      color="warning"
                      label=${this.#t.term('tipTopTipTap_cleanUp')}
                      @click=${this.#cleanUp}></uui-button>`
                : nothing}
            <uui-popover-container id="details" placement="top-start">
                <umb-popover-layout>
                    <ul>
                        ${DETAIL_ORDER.filter((kind) => counts[kind] > 0).map(
                            (kind) => html`<li>${this.#t.term(`tipTopTipTap_${kind}`, counts[kind])}</li>`,
                        )}
                    </ul>
                    ${canClean ? html`<p>${this.#t.term('tipTopTipTap_howToFix')}</p>` : nothing}
                </umb-popover-layout>
            </uui-popover-container>
        `;
    }

    static override readonly styles = css`
        :host {
            display: inline-flex;
            align-items: center;
            gap: var(--uui-size-2);
        }

        .notice {
            display: inline-flex;
            align-items: center;
            gap: var(--uui-size-2);
            color: var(--uui-color-warning-standalone);
            font-weight: bold;
        }

        .notice.done {
            color: var(--uui-color-positive-standalone);
        }

        umb-popover-layout {
            max-width: 28rem;
            padding: var(--uui-size-space-4) var(--uui-size-space-5);
        }

        ul {
            margin: 0 0 var(--uui-size-space-3);
            padding-left: var(--uui-size-space-5);
        }

        li + li {
            margin-top: var(--uui-size-space-2);
        }

        p {
            margin: 0;
        }
    `;
}

export { UmbTipTopTipTapInvisibleMediaStatusbarElement as element };
export default UmbTipTopTipTapInvisibleMediaStatusbarElement;

declare global {
    interface HTMLElementTagNameMap {
        'umb-tip-top-tip-tap-invisible-media-statusbar': UmbTipTopTipTapInvisibleMediaStatusbarElement;
    }
}
