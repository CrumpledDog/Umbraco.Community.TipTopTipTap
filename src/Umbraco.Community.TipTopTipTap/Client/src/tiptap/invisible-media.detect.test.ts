// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { detectInvisibleMedia, MEDIA_PATH_PREFIX, type InvisibleMediaKind } from './invisible-media.detect.js';

const UDI = 'umb://media/99999999-aaaa-bbbb-cccc-000000000001';

function kinds(markup: string): Array<InvisibleMediaKind> {
    return detectInvisibleMedia(markup).issues.map((issue) => issue.kind);
}

describe('detectInvisibleMedia', () => {
    describe('clean markup', () => {
        it.each([
            ['empty string', ''],
            ['null-ish markup', undefined as unknown as string],
            ['no images', '<p>Hello <strong>world</strong></p>'],
            ['valid media image', `<p><img src="/media/abc/x.jpg" data-udi="${UDI}" width="500" height="300"></p>`],
            ['valid media image without size', `<p><img src="/media/abc/x.jpg" data-udi="${UDI}"></p>`],
            ['external image', '<p><img src="https://example.com/e.jpg"></p>'],
            ['external image, protocol relative', '<p><img src="//example.com/e.jpg"></p>'],
            ['relative image outside the media folder', '<p><img src="/images/logo.png"></p>'],
            ['image with only a max-width of zero', `<p><img src="/media/a.jpg" data-udi="${UDI}" style="max-width: 0"></p>`],
            ['width auto', `<p><img src="/media/a.jpg" data-udi="${UDI}" width="auto"></p>`],
        ])('reports nothing for %s', (_name, markup) => {
            const result = detectInvisibleMedia(markup);
            expect(result.total).toBe(0);
            expect(result.issues).toEqual([]);
            expect(result.counts).toEqual({ dropped: 0, noPicture: 0, zeroSize: 0, noUdi: 0 });
        });
    });

    describe('dropped: no usable src, discarded when the editor loads', () => {
        it('flags an image with no src and no data-udi', () => {
            expect(kinds('<p>a<img style="width: 0px; height: 0px;"></p>')).toEqual(['dropped']);
        });

        it('flags an image with a data-udi but no src', () => {
            expect(kinds(`<p>a<img data-udi="${UDI}" style="width: 0px; height: 0px;"></p>`)).toEqual(['dropped']);
        });

        it('flags a missing src whatever the size, not only zero size', () => {
            expect(kinds(`<p>a<img data-udi="${UDI}" width="500" height="300"></p>`)).toEqual(['dropped']);
        });

        it('flags an inline data: image, which the editor also discards', () => {
            expect(kinds('<p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></p>')).toEqual(['dropped']);
        });

        it('flags an image sitting directly at the top level', () => {
            expect(kinds(`<img data-udi="${UDI}">`)).toEqual(['dropped']);
        });

        it('matches the tag case-insensitively', () => {
            expect(kinds('<P>a<IMG STYLE="width:0;height:0"></P>')).toEqual(['dropped']);
        });
    });

    describe('noPicture: a src that cannot show anything', () => {
        it('flags a query-string-only src left by an unresolved media item', () => {
            expect(kinds(`<p><img src="?rmode=max&amp;width=500" data-udi="${UDI}"></p>`)).toEqual(['noPicture']);
        });

        it('flags an empty src, which is what the server writes for deleted media that had a src', () => {
            expect(kinds(`<p><img src="" data-udi="${UDI}"></p>`)).toEqual(['noPicture']);
        });

        it('flags a whitespace-only src', () => {
            expect(kinds('<p><img src="   "></p>')).toEqual(['noPicture']);
        });
    });

    describe('zeroSize: cannot be seen', () => {
        it.each([
            ['width and height attributes', '<img src="/media/a.jpg" width="0" height="0">'],
            ['width attribute only', '<img src="/media/a.jpg" width="0" height="300">'],
            ['height attribute only', '<img src="/media/a.jpg" width="500" height="0">'],
            ['px units', '<img src="/media/a.jpg" width="0px" height="0px">'],
            ['inline style', '<img src="/media/a.jpg" style="width: 0px; height: 0px;">'],
            ['inline style without units', '<img src="/media/a.jpg" style="width:0;height:0">'],
            ['inline style, one side', '<img src="/media/a.jpg" style="height: 0">'],
            ['a percentage', '<img src="/media/a.jpg" width="0%">'],
            ['a decimal zero', '<img src="/media/a.jpg" width="0.0">'],
        ])('flags %s', (_name, img) => {
            expect(kinds(`<p>${img}</p>`)).toEqual(['zeroSize']);
        });

        it('flags a zero-size image even when it has a data-udi', () => {
            expect(kinds(`<p><img src="/media/a.jpg" data-udi="${UDI}" width="0" height="0"></p>`)).toEqual(['zeroSize']);
        });

        it('does not treat a small size as zero', () => {
            expect(kinds(`<p><img src="/media/a.jpg" data-udi="${UDI}" width="1" height="1"></p>`)).toEqual([]);
        });

        it('flags a zero-size external image too', () => {
            // A tracking pixel is a deliberate zero-size image, but it is still invisible to the editor.
            expect(kinds('<p><img src="https://example.com/p.gif" width="0" height="0"></p>')).toEqual(['zeroSize']);
        });
    });

    describe('noUdi: in the media folder but not linked to the media library', () => {
        it('flags a media path with no data-udi', () => {
            expect(kinds('<p><img src="/media/abc/y.jpg" width="500" height="300"></p>')).toEqual(['noUdi']);
        });

        it('flags an empty data-udi', () => {
            expect(kinds('<p><img src="/media/abc/y.jpg" data-udi=""></p>')).toEqual(['noUdi']);
        });

        it('matches the media folder case-insensitively', () => {
            expect(kinds('<p><img src="/Media/abc/y.jpg"></p>')).toEqual(['noUdi']);
        });

        it('only matches the configured prefix, not a lookalike folder', () => {
            expect(MEDIA_PATH_PREFIX).toBe('/media/');
            expect(kinds('<p><img src="/media2/abc/y.jpg"></p>')).toEqual([]);
            expect(kinds('<p><img src="/mediafiles/y.jpg"></p>')).toEqual([]);
        });

        it('does not flag an absolute URL that happens to contain /media/', () => {
            expect(kinds('<p><img src="https://cdn.example.com/media/y.jpg"></p>')).toEqual([]);
        });
    });

    describe('counting and precedence', () => {
        it('reports each image once, under the first rule that matches', () => {
            // no src AND zero size: dropped wins. src + zero size + no udi: zeroSize wins over noUdi.
            const result = detectInvisibleMedia(
                '<p><img style="width:0;height:0"></p><p><img src="/media/a.jpg" width="0" height="0"></p>',
            );
            expect(result.issues.map((i) => i.kind)).toEqual(['dropped', 'zeroSize']);
            expect(result.total).toBe(2);
        });

        it('counts several images across paragraphs', () => {
            const result = detectInvisibleMedia(
                [
                    '<p><img></p>',
                    '<p><img></p>',
                    `<p><img src="" data-udi="${UDI}"></p>`,
                    '<p><img src="/media/a.jpg" width="0"></p>',
                    '<p><img src="/media/b.jpg"></p>',
                    `<p><img src="/media/c.jpg" data-udi="${UDI}"></p>`,
                ].join(''),
            );
            expect(result.counts).toEqual({ dropped: 2, noPicture: 1, zeroSize: 1, noUdi: 1 });
            expect(result.total).toBe(5);
        });

        it('includes the opening tag so a problem image can be identified', () => {
            const [issue] = detectInvisibleMedia('<p><img data-udi="x"></p>').issues;
            expect(issue.snippet).toContain('data-udi="x"');
        });
    });

    describe('markup captured from a live Umbraco backoffice', () => {
        // The exact value the Management API returned for a page whose stored markup was written
        // directly into the database. Note case 7: the server rewrote its src to "".
        const live = [
            `<p>CASE1 no-src no-udi 0x0<img style="width: 0px; height: 0px;"></p>`,
            `<p>CASE2 no-src dead-udi 0x0<img data-udi="${UDI}" style="width: 0px; height: 0px;"></p>`,
            `<p>CASE3 src no-udi attrs 0x0<img src="/media/abc/x.jpg" width="0" height="0"></p>`,
            `<p>CASE4 src /media/ no-udi<img src="/media/abc/y.jpg" width="500" height="300"></p>`,
            `<p>CASE5 stripped src dead-udi<img src="?rmode=max&amp;width=500" data-udi="${UDI}"></p>`,
            `<p>CASE6 external<img src="https://example.com/e.jpg"></p>`,
            `<p>CASE7 src plus dead-udi<img src="" data-udi="${UDI}"></p>`,
            `<p>CASE8 no-src dead-udi, normal size attrs<img data-udi="${UDI}" width="500" height="300"></p>`,
        ].join('');

        it('classifies every case the same way the editor behaved', () => {
            expect(kinds(live)).toEqual([
                'dropped', // 1: editor discards it
                'dropped', // 2: editor discards it
                'zeroSize', // 3: kept, but invisible
                'noUdi', // 4: kept, not linked to the media library
                'noPicture', // 5: kept, shows a broken picture
                // 6: external image, fine
                'noPicture', // 7: kept, shows a broken picture
                'dropped', // 8: editor discards it, even at a normal size
            ]);
        });
    });
});
