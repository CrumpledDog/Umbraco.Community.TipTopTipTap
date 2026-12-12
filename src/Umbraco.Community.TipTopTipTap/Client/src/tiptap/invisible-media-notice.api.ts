import { UmbTiptapExtensionApiBase } from '@umbraco-cms/backoffice/tiptap';
import { InvisibleMediaNotice } from './invisible-media-notice.extension.js';

export default class InvisibleMediaNoticeExtensionApi extends UmbTiptapExtensionApiBase {
    getTiptapExtensions() {
        return [InvisibleMediaNotice];
    }
}
