import { describe, expect, it } from 'vitest'
import {
  stepVisits,
  VISITS_STEP,
} from '../src/popup/components/CarbonEstimateCard'

describe('stepVisits', () => {
  it('moves a thousand up or down', () => {
    expect(VISITS_STEP).toBe(1000)
    expect(stepVisits(10_000, 1)).toBe(11_000)
    expect(stepVisits(10_000, -1)).toBe(9_000)
  })

  it('keeps a value that is not a round thousand', () => {
    expect(stepVisits(2_500, 1)).toBe(3_500)
  })

  it('never goes below 1', () => {
    expect(stepVisits(1_000, -1)).toBe(1)
    expect(stepVisits(1, -1)).toBe(1)
  })
})
