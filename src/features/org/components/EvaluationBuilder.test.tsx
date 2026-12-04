import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { AuthoredSurvey } from '../../../api/orgTypes';
import { EvaluationBuilder } from './EvaluationBuilder';

function makeSurvey(prompt = 'Hello world'): AuthoredSurvey {
  return {
    id: 'survey-1',
    version: 1,
    seminarId: 'seminar-1',
    title: 'Evaluation',
    instructions: '',
    sections: [
      {
        id: 'section-1',
        title: 'Section 1',
        questions: [
          {
            id: 'q-1',
            type: 'paragraph',
            prompt,
            required: false,
            maxLength: 500,
            placeholder: 'Your answer',
          },
        ],
      },
    ],
  };
}

function selectTextRange(node: Text, start: number, end: number) {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

describe('EvaluationBuilder rich-text prompt editor', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('applies and toggles bold, italic, and underline formatting via Selection/Range', () => {
    const onChange = vi.fn();
    function Harness() {
      const [survey, setSurvey] = useState(() => makeSurvey('Hello world'));
      return (
        <EvaluationBuilder
          survey={survey}
          onChange={(next) => {
            setSurvey(next);
            onChange(next);
          }}
        />
      );
    }

    render(<Harness />);
    const editor = screen.getByRole('textbox', { name: 'Question prompt' });
    fireEvent.focus(editor);

    const textNode = editor.firstChild as Text;
    selectTextRange(textNode, 6, 11);

    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(editor.innerHTML).toBe('Hello <strong>world</strong>');
    expect(onChange.mock.calls.at(-1)?.[0].sections[0]?.questions[0]?.prompt).toBe(
      'Hello <strong>world</strong>',
    );

    // Clicking Bold again unwraps the active bold selection
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(editor.innerHTML).toBe('Hello world');
    expect(onChange.mock.calls.at(-1)?.[0].sections[0]?.questions[0]?.prompt).toBe('Hello world');

    fireEvent.click(screen.getByRole('button', { name: 'Italic' }));
    expect(editor.innerHTML).toBe('Hello <em>world</em>');

    fireEvent.click(screen.getByRole('button', { name: 'Underline' }));
    expect(editor.innerHTML).toBe('Hello <em><u>world</u></em>');

    // Toggling Italic off preserves the nested underline tag
    fireEvent.click(screen.getByRole('button', { name: 'Italic' }));
    expect(editor.innerHTML).toBe('Hello <u>world</u>');
  });

  it('pastes plain text via Selection/Range without HTML tags', () => {
    const onChange = vi.fn();
    render(<EvaluationBuilder survey={makeSurvey('Hello world')} onChange={onChange} />);

    const editor = screen.getByRole('textbox', { name: 'Question prompt' });
    fireEvent.focus(editor);
    const textNode = editor.firstChild as Text;
    selectTextRange(textNode, 6, 11);

    fireEvent.paste(editor, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? '<b>team</b>' : ''),
      },
    });

    expect(editor.textContent).toBe('Hello <b>team</b>');
    expect(editor.querySelector('b')).toBeNull();
    expect(onChange.mock.calls.at(-1)?.[0].sections[0]?.questions[0]?.prompt).toBe(
      'Hello &lt;b&gt;team&lt;/b&gt;',
    );
  });
});
