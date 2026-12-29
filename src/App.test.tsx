import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('отображает заглушку Этапа 0', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'LifeQuest' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Этап 0: каркас готов')).toBeInTheDocument();
  });
});
