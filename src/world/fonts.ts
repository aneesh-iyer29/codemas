/* Fonts for text in the 3D world (drei <Text>, drawn by troika), matching the owner's site: Newsreader for
   titles and signboards, Inter for small lines and name tags. Courier Prime stays the mono. Troika reads
   .woff or .ttf (not .woff2), so these are static cuts made from the variable fonts: Newsreader at weight 600
   and its display optical size (72, as the site sets its display type), Inter 500 and 600 at text size, each
   subset to Latin plus punctuation, arrows and math signs. */
export const FONT_DISPLAY = '/fonts/newsreader-latin-600-normal.woff'
export const FONT_BODY = '/fonts/inter-latin-500-normal.woff'
export const FONT_STRONG = '/fonts/inter-latin-600-normal.woff'
export const FONT_MONO = '/fonts/courier-prime-latin-700-normal.woff'
