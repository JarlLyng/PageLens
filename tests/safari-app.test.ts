import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import pkg from '../package.json'

describe('the Safari app', () => {
  it('has the same version as the extension', () => {
    const project = readFileSync('safari/project.yml', 'utf8')
    const version = /MARKETING_VERSION: ['"]([\d.]+)['"]/.exec(project)?.[1]
    expect(version).toBe(pkg.version)
  })
})
