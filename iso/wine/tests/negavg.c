/* 1.6.4 Part 9, patch 0001's test program (docs/plan-1.6.4.md). Built with mingw-w64, run in Wine by negavg_t.sh.
 *
 * Starport GE drew its window titles mirror-image in Wine: it asks for its own font with a set width (lfWidth 5), and that
 * font's OS/2 table stores its average character width as -363. Wine divides the width asked for by that average, the ratio
 * comes out negative, and the text is flipped. Windows draws it upright.
 *
 * This program loads the test's own font (negavg_font.py makes it; never a game's), privately, and draws "F" with a set width
 * into a white 32-bit DIB, twice:
 *   big:   height 64, width 24. "F"'s bar is on its left: upright, the leftmost inked column is the tallest; mirrored, the
 *          rightmost is.
 *   small: height 24, width 5 (the game's own width). Upright ink starts at or right of the pen's place; mirrored ink lies
 *          to its left.
 * It prints one line per drawing and one verdict line, and exits 0 when both are upright, 1 when either is mirrored, 2 when
 * nothing could be drawn (the font did not load, or nothing was inked).
 *
 * Usage: negavg.exe FONT.ttf [FACE]   (FACE defaults to "Rudolf NegAvg")
 */
#include <windows.h>
#include <stdio.h>
#include <string.h>

#define W 400
#define H 160

static int draw(const wchar_t *face, int height, int width, int pen_x, const char *name)
{
    BITMAPINFO bi;
    DWORD *px = NULL;
    HDC dc = CreateCompatibleDC(NULL);
    HBITMAP bm;
    HFONT f, old;
    TEXTMETRICW tm;
    int x, y, minx = W, maxx = -1, ink = 0, leftcol = 0, rightcol = 0, verdict;

    memset(&bi, 0, sizeof(bi));
    bi.bmiHeader.biSize = sizeof(bi.bmiHeader);
    bi.bmiHeader.biWidth = W;
    bi.bmiHeader.biHeight = -H;
    bi.bmiHeader.biPlanes = 1;
    bi.bmiHeader.biBitCount = 32;
    bi.bmiHeader.biCompression = BI_RGB;
    bm = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, (void **)&px, NULL, 0);
    if (!bm || !px) { printf("%s: no DIB\n", name); return 2; }
    SelectObject(dc, bm);
    for (x = 0; x < W * H; x++) px[x] = 0xffffff;

    f = CreateFontW(-height, width, 0, 0, FW_BOLD, 0, 0, 0, DEFAULT_CHARSET, OUT_TT_ONLY_PRECIS, CLIP_DEFAULT_PRECIS,
                    NONANTIALIASED_QUALITY, DEFAULT_PITCH, face);
    old = SelectObject(dc, f);
    {
        wchar_t got[LF_FACESIZE] = L"";
        GetTextFaceW(dc, LF_FACESIZE, got);
        if (wcscmp(got, face)) { printf("%s: the font did not load (got face \"%ls\")\n", name, got); return 2; }
    }
    GetTextMetricsW(dc, &tm);
    SetBkMode(dc, TRANSPARENT);
    SetTextColor(dc, RGB(0, 0, 0));
    SetTextAlign(dc, TA_LEFT | TA_TOP);
    TextOutW(dc, pen_x, 20, L"F", 1);
    GdiFlush();

    for (y = 0; y < H; y++)
        for (x = 0; x < W; x++)
            if ((px[y * W + x] & 0xffffff) != 0xffffff) {
                ink++;
                if (x < minx) minx = x;
                if (x > maxx) maxx = x;
            }
    if (ink)
        for (y = 0; y < H; y++) {
            if ((px[y * W + minx] & 0xffffff) != 0xffffff) leftcol++;
            if ((px[y * W + maxx] & 0xffffff) != 0xffffff) rightcol++;
        }

    if (!ink) verdict = 2;
    else if (minx < pen_x - 1) verdict = 1;                  /* drawn to the left of the pen: flipped */
    else if (maxx - minx >= 6 && leftcol <= rightcol) verdict = 1;  /* the tall bar is on the right */
    else verdict = 0;
    printf("%s: lfWidth %d height %d tmAveCharWidth %ld tmMaxCharWidth %ld ink %d x %d..%d (pen at %d) left column %d right column %d: %s\n",
           name, width, height, (long)tm.tmAveCharWidth, (long)tm.tmMaxCharWidth, ink, minx, maxx, pen_x, leftcol, rightcol,
           verdict == 0 ? "upright" : verdict == 1 ? "MIRRORED" : "nothing drawn");
    SelectObject(dc, old);
    DeleteObject(f);
    DeleteObject(bm);
    DeleteDC(dc);
    return verdict;
}

int main(int argc, char **argv)
{
    wchar_t path[MAX_PATH], face[LF_FACESIZE] = L"Rudolf NegAvg";
    int big, small;

    if (argc < 2) { printf("usage: negavg.exe FONT.ttf [FACE]\n"); return 2; }
    MultiByteToWideChar(CP_ACP, 0, argv[1], -1, path, MAX_PATH);
    if (argc > 2) MultiByteToWideChar(CP_ACP, 0, argv[2], -1, face, LF_FACESIZE);
    if (!AddFontResourceExW(path, FR_PRIVATE, 0)) { printf("AddFontResourceEx failed for %s\n", argv[1]); return 2; }
    big = draw(face, 64, 24, 200, "big");
    small = draw(face, 24, 5, 200, "small");
    RemoveFontResourceExW(path, FR_PRIVATE, 0);
    if (big == 2 || small == 2) { printf("verdict: nothing drawn\n"); return 2; }
    printf("verdict: %s\n", big || small ? "MIRRORED" : "upright");
    return big || small ? 1 : 0;
}
