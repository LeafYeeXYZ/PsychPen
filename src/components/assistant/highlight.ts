import dark from '@pierre/highlights/themes/github-dark'
import light from '@pierre/highlights/themes/github-light'
import { createHighlightsPlugin } from '@pierre/words/highlights'

export const highlighter = createHighlightsPlugin({
  themes: { light, dark },
  defaultColor: CSS.supports('color', 'light-dark(#000, #fff)') ? 'light-dark()' : false,
})
