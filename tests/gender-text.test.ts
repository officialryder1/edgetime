import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GenderText } from '@/components/ui/gender-text'

const html = (text: string) => renderToStaticMarkup(createElement(GenderText, null, text))

describe('gender words in labels', () => {
  it('colours women pink and men blue, never "men" inside "women"', () => {
    expect(html('100m, Women, U20')).toBe('100m, <span class="text-women">Women</span>, U20')
    expect(html('100m, Men')).toBe('100m, <span class="text-men">Men</span>')
    expect(html('Female')).toBe('<span class="text-women">Female</span>')
    expect(html('Women’s events')).toBe('<span class="text-women">Women’s</span> events')
  })

  it('leaves other text alone', () => {
    expect(html('4 × 400m, Mixed, Senior')).toBe('4 × 400m, Mixed, Senior')
    expect(html('Yemen Omen Club')).toBe('Yemen Omen Club')
  })
})
