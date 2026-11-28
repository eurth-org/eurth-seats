/**
 * Easter eggs that hang on what is typed.
 */

/**
 * Mexican mode: true when any of these names has a word that begins with "mex" (Mexico,
 * Mexican, México, or just Mex), in any case. The chamber then does the wave.
 */
export function mexican(...names: string[]): boolean {
  return names.some((name) => /(?:^|[^\p{L}])m[eé]x/iu.test(name));
}
