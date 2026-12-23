# Tourist Mono

The app's one typeface: OCR-B, as on a passport's machine-readable lines.

It is a modified copy of [Raisty's OCR-B](https://github.com/jaycee723/ocr-b) (version 1.1), under
the SIL Open Font License in `OFL.txt`. "OCR-B" is a Reserved Font Name there, so the copy has its own.

What changed (with fontTools):

- Every glyph is 886 units wide. The digits and a few letters were narrower or wider.
- Added an en dash, a minus sign and an ellipsis, made from the hyphen and full stop.
- 1400 units per em instead of 1024, so text is about the size of other fonts at the same `font-size`.
- Hinting removed, and saved as WOFF2.

It has one weight and Latin letters only. Arrows, stars and other scripts come from the fallback fonts.
