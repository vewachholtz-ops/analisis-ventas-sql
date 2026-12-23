import { expect, it } from 'vitest'
import { cambiosQueNoCalzan } from './sql'

it('cada cambio que adapta sql/ a un archivo propio encuentra su texto', () => {
  expect(cambiosQueNoCalzan()).toEqual([])
})
