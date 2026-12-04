import { describe, expect, it } from 'vitest';
import type { Survey, SurveyQuestion } from '../../api/types';
import { isAnswered, missingMessage, sanitizeAnswers, validateSurvey } from './validation';

const scaleQ: SurveyQuestion = {
  id: 'q-scale',
  type: 'scale',
  prompt: 'Rate clarity',
  required: true,
  min: 1,
  max: 5,
  startLabel: 'Poor',
  endLabel: 'Excellent',
};

const ratingQ: SurveyQuestion = {
  id: 'q-rating',
  type: 'rating',
  prompt: 'Overall stars',
  required: true,
  max: 5,
  descriptors: ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'],
};

const choiceQ: SurveyQuestion = {
  id: 'q-choice',
  type: 'choice',
  prompt: 'Best segment',
  required: true,
  columns: 1,
  options: [
    { value: 'talk', label: 'Main talk' },
    { value: 'qa', label: 'Q&A' },
  ],
};

const checkboxQ: SurveyQuestion = {
  id: 'q-checkbox',
  type: 'checkbox',
  prompt: 'Topics enjoyed',
  required: true,
  columns: 1,
  options: [
    { value: 'security', label: 'Security' },
    { value: 'ux', label: 'UX' },
  ],
};

const paragraphQ: SurveyQuestion = {
  id: 'q-paragraph',
  type: 'paragraph',
  prompt: 'Additional comments',
  required: false,
  maxLength: 10,
  placeholder: 'Write here',
};

const requiredParagraphQ: SurveyQuestion = {
  ...paragraphQ,
  id: 'q-paragraph-req',
  required: true,
};

const survey: Survey = {
  id: 'survey-1',
  seminarId: 'seminar-1',
  version: 1,
  sections: [
    {
      id: 'sec-1',
      title: 'General',
      questions: [scaleQ, ratingQ, choiceQ, checkboxQ, paragraphQ, requiredParagraphQ],
    },
  ],
};

describe('evaluation validation', () => {
  it('checks whether each question type is answered', () => {
    expect(isAnswered(scaleQ, {})).toBe(false);
    expect(isAnswered(scaleQ, { 'q-scale': '4' })).toBe(true);

    expect(isAnswered(checkboxQ, { 'q-checkbox': '[]' })).toBe(false);
    expect(isAnswered(checkboxQ, { 'q-checkbox': 'not-json' })).toBe(false);
    expect(isAnswered(checkboxQ, { 'q-checkbox': '["security"]' })).toBe(true);

    expect(isAnswered(paragraphQ, { 'q-paragraph': '   ' })).toBe(false);
    expect(isAnswered(paragraphQ, { 'q-paragraph': 'Great!' })).toBe(true);
  });

  it('produces specific missing messages per question type', () => {
    expect(missingMessage(scaleQ)).toBe('Select a number from 1 to 5.');
    expect(missingMessage(ratingQ)).toBe('Select a rating from 1 to 5 stars.');
    expect(missingMessage(choiceQ)).toBe('Choose one option.');
    expect(missingMessage(checkboxQ)).toBe('Select at least one option.');
    expect(missingMessage(paragraphQ)).toBe('Write your answer.');
  });

  it('flags only unanswered required questions in validateSurvey', () => {
    const errors = validateSurvey(survey, {
      'q-scale': '5',
      'q-choice': 'talk',
      'q-paragraph-req': '   ',
    });

    expect(errors).toEqual({
      'q-rating': 'Select a rating from 1 to 5 stars.',
      'q-checkbox': 'Select at least one option.',
      'q-paragraph-req': 'Write your answer.',
    });
    expect(errors['q-paragraph']).toBeUndefined();
  });

  it('sanitizes draft answers by dropping invalid values, truncating paragraphs, and deduplicating checkboxes', () => {
    const clean = sanitizeAnswers(survey, {
      'q-scale': '6', // out of range
      'q-rating': '3',
      'q-choice': 'unknown-option',
      'q-checkbox': JSON.stringify(['security', 'security', 'ux']),
      'q-paragraph': '123456789012345', // exceeds maxLength 10
      'q-unknown': 'should-be-dropped',
    });

    expect(clean).toEqual({
      'q-rating': '3',
      'q-checkbox': JSON.stringify(['security', 'ux']),
      'q-paragraph': '1234567890',
    });
  });

  it('drops checkbox answers containing non-option items or malformed JSON', () => {
    expect(
      sanitizeAnswers(survey, { 'q-checkbox': JSON.stringify(['security', 'invalid']) }),
    ).toEqual({});
    expect(
      sanitizeAnswers(survey, { 'q-checkbox': '{bad-json' }),
    ).toEqual({});
  });
});
