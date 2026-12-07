import { describe, expect, it } from 'vitest'
import type { ExamQuestionSnapshot } from './examAllocation'
import { scoreAttempt } from './scoringEngine'
import type { Json } from '../types/database'

function buildSampleSnapshot(): ExamQuestionSnapshot {
  return {
    version: 1,
    generatedAt: '2026-12-07T00:00:00.000Z',
    totalPoints: 20,
    questions: [
      {
        questionId: 'q-mcq',
        orderIndex: 0,
        questionType: 'mcq',
        difficulty: 'easy',
        topic: 'Physics',
        prompt: 'SI unit of force?',
        points: 2,
        negativeMarks: 0.5,
        payload: { options: ['Joule', 'Newton', 'Watt', 'Pascal'] },
        // Displayed index 1 ('Newton') maps to original index 0
        optionOrder: [2, 0, 3, 1],
      },
      {
        questionId: 'q-multi-partial',
        orderIndex: 1,
        questionType: 'multiple_select',
        difficulty: 'medium',
        topic: 'Math',
        prompt: 'Select prime numbers:',
        points: 4,
        negativeMarks: 1,
        payload: {
          options: ['2', '3', '4', '6'],
          scoringMode: 'partial',
        },
      },
      {
        questionId: 'q-numerical',
        orderIndex: 2,
        questionType: 'numerical',
        difficulty: 'medium',
        topic: 'Physics',
        prompt: 'Value of g (m/s^2)?',
        points: 3,
        negativeMarks: 0,
        payload: { unit: 'm/s^2' },
      },
      {
        questionId: 'q-tf',
        orderIndex: 3,
        questionType: 'true_false',
        difficulty: 'easy',
        topic: 'Biology',
        prompt: 'Mitochondria produce ATP.',
        points: 1,
        negativeMarks: 0.25,
        payload: {},
      },
      {
        questionId: 'q-ar',
        orderIndex: 4,
        questionType: 'assertion_reason',
        difficulty: 'hard',
        topic: 'Chemistry',
        prompt: 'Evaluate assertion and reason.',
        points: 2,
        negativeMarks: 0.5,
        payload: {
          assertion: 'Water boils at 100C at 1 atm.',
          reason: 'Vapor pressure equals atmospheric pressure at 100C.',
          options: ['A', 'B', 'C', 'D'],
        },
      },
      {
        questionId: 'q-one-word',
        orderIndex: 5,
        questionType: 'one_word',
        difficulty: 'easy',
        topic: 'Biology',
        prompt: 'Process of water diffusion across semipermeable membrane?',
        points: 2,
        negativeMarks: 0,
        payload: { caseSensitive: false },
      },
      {
        questionId: 'q-case',
        orderIndex: 6,
        questionType: 'case_study',
        difficulty: 'hard',
        topic: 'Physics',
        prompt: 'Motion scenario',
        points: 6,
        negativeMarks: 0,
        payload: {
          passage: 'A car accelerates uniformly from rest.',
          subquestions: [
            { id: 'sq-1', prompt: 'Unit of acceleration?', type: 'one_word' },
            {
              id: 'sq-2',
              prompt: 'Velocity increases linearly?',
              type: 'true_false',
            },
            {
              id: 'sq-3',
              prompt: 'Pick correct statement',
              type: 'mcq',
              options: ['Option B', 'Option A'],
            },
          ],
        },
        subquestionOptionOrders: {
          'sq-3': [1, 0],
        },
      },
    ],
  }
}

const sampleKeys: Record<string, Json> = {
  'q-mcq': { correctIndex: 0 },
  'q-multi-partial': { correctIndices: [0, 1], scoringMode: 'partial' },
  'q-numerical': { target: 9.81, tolerance: 0.05 },
  'q-tf': { answer: true },
  'q-ar': { correctOption: 'A' },
  'q-one-word': { acceptedAnswers: ['osmosis'] },
  'q-case': {
    answers: [
      { id: 'sq-1', type: 'one_word', acceptedAnswers: ['m/s^2'] },
      { id: 'sq-2', type: 'true_false', answer: true },
      { id: 'sq-3', type: 'mcq', correctIndex: 0 },
    ],
  },
}

describe('scoreAttempt', () => {
  it('awards full score when all 7 question types are answered correctly', () => {
    const snapshot = buildSampleSnapshot()
    const result = scoreAttempt({
      snapshot,
      answersState: {
        currentIndex: 0,
        markedForReview: [],
        responses: {
          'q-mcq': 1, // maps via optionOrder[1] => 0
          'q-multi-partial': [0, 1],
          'q-numerical': '9.8', // within 0.05 of 9.81
          'q-tf': true,
          'q-ar': 'a', // case-insensitive
          'q-one-word': '  Osmosis  ',
          'q-case': {
            'sq-1': 'm/s^2',
            'sq-2': true,
            'sq-3': 1, // maps via subquestionOptionOrders['sq-3'][1] => 0
          },
        },
      },
      answerKeysByQuestionId: sampleKeys,
    })

    expect(result.score).toBe(20)
    expect(result.max_score).toBe(20)
    expect(result.percentage).toBe(100)
    expect(result.accuracy).toBe(100)
    expect(result.correctCount).toBe(7)
    expect(result.unansweredCount).toBe(0)
  })

  it('awards 0 marks with no negative penalty for unanswered questions', () => {
    const snapshot = buildSampleSnapshot()
    const result = scoreAttempt({
      snapshot,
      answersState: {
        currentIndex: 0,
        markedForReview: [],
        responses: {},
      },
      answerKeysByQuestionId: sampleKeys,
    })

    expect(result.score).toBe(0)
    expect(result.max_score).toBe(20)
    expect(result.percentage).toBe(0)
    expect(result.accuracy).toBe(0)
    expect(result.unansweredCount).toBe(7)
    expect(result.breakdown.every((b) => b.earnedPoints === 0)).toBe(true)
  })

  it('supports partial credit on multiple_select and case_study and negative marks on wrong answers', () => {
    const snapshot = buildSampleSnapshot()
    const result = scoreAttempt({
      snapshot,
      answersState: {
        currentIndex: 0,
        markedForReview: [],
        responses: {
          'q-mcq': 0, // wrong: maps to 2, negative -0.5
          'q-multi-partial': [0], // 1 of 2 correct => +2
          'q-numerical': '10.5', // outside tolerance => 0 (neg 0)
          'q-tf': false, // wrong => -0.25
          'q-case': {
            'sq-1': 'm/s^2', // 1 of 3 subquestions correct => +2
            'sq-2': false,
            'sq-3': 0,
          },
        },
      },
      answerKeysByQuestionId: sampleKeys,
    })

    // -0.5 + 2 + 0 - 0.25 + 2 = 3.25
    expect(result.score).toBe(3.25)
    expect(result.partialCount).toBe(2)
    expect(result.wrongCount).toBe(3)
    expect(result.unansweredCount).toBe(2)
  })

  it('applies exact mode penalty when multiple_select is configured as exact', () => {
    const snapshot = buildSampleSnapshot()
    const exactKeys: Record<string, Json> = {
      ...sampleKeys,
      'q-multi-partial': { correctIndices: [0, 1], scoringMode: 'exact' },
    }
    const result = scoreAttempt({
      snapshot,
      answersState: {
        currentIndex: 0,
        markedForReview: [],
        responses: {
          'q-multi-partial': [0],
        },
      },
      answerKeysByQuestionId: exactKeys,
    })

    const multi = result.breakdown.find((b) => b.questionId === 'q-multi-partial')
    expect(multi?.status).toBe('wrong')
    expect(multi?.earnedPoints).toBe(-1)
  })
})
