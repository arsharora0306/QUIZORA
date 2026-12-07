import { describe, expect, it } from 'vitest'
import { parseBulkQuestionsInput } from './bulkQuestionImport'

describe('bulkQuestionImport', () => {
  it('parses valid CSV rows and rejects unsupported essay rows with row numbers', () => {
    const csv = [
      'question_type,difficulty,topic,prompt,points,negative_marks,options,correct_answer,tolerance,unit',
      'mcq,easy,Physics,"What is SI unit of force?",2,0.5,Newton|Joule|Watt,0,,',
      'essay,hard,Physics,"Write an essay on gravity.",5,0,,,,',
      'numerical,medium,Math,"Value of pi?",3,0,,,3.14,0.01,',
    ].join('\n')

    const result = parseBulkQuestionsInput(csv, 'csv')
    expect(result.validQuestions).toHaveLength(1)
    expect(result.validQuestions[0].question_type).toBe('mcq')
    expect(result.errors).toHaveLength(2)
    expect(result.errors[0].row).toBe(3)
    expect(result.errors[0].message).toContain('essay')
  })
})
