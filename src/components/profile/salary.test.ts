import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Profile } from '@/db/schema'
import { SalarySection } from './salary'

describe('SalarySection', () => {
  it('points to Estrategias for the salary rules', () => {
    const profile = { targetSalaryUsdMonth: 3000, floorSalaryUsdMonth: 2500 } as Profile
    const text = renderToStaticMarkup(createElement(SalarySection, { profile })).replace(/<[^>]+>/g, '')
    expect(text).toContain('Las reglas de salario de cada estrategia se editan en Estrategias.')
  })
})
