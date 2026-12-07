import { describe, expect, it } from 'vitest'
import {
  getAllTeacherIds,
  parseTeacherPatternNumber,
  verifyTeacherPatternCredentials,
} from './teacherAccess'

describe('teacherAccess', () => {
  it('generates exactly 50 teacher IDs from teacher11 to teacher550', () => {
    const ids = getAllTeacherIds()
    expect(ids).toHaveLength(50)
    expect(ids[0]).toBe('teacher11')
    expect(ids[1]).toBe('teacher22')
    expect(ids[2]).toBe('teacher33')
    expect(ids[49]).toBe('teacher550')
  })

  it('validates matching teacherN and quizoraN credentials and rejects mismatches', () => {
    expect(parseTeacherPatternNumber('teacher11')).toBe(11)
    expect(parseTeacherPatternNumber('teacher550')).toBe(550)
    expect(parseTeacherPatternNumber('teacher12')).toBeNull()
    expect(parseTeacherPatternNumber('teacher561')).toBeNull()

    const valid = verifyTeacherPatternCredentials('teacher22', ['quizora', '22'].join(''))
    expect(valid?.teacherId).toBe('teacher22')
    expect(valid?.profile.role).toBe('teacher')

    expect(verifyTeacherPatternCredentials('teacher22', ['quizora', '11'].join(''))).toBeNull()
  })
})
