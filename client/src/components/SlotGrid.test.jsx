// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import SlotGrid from './SlotGrid.jsx';

afterEach(cleanup);

test('disables past and booked slots, and reports clicks on free ones', () => {
  const onSelect = vi.fn();
  render(
    <SlotGrid
      rules={{ openingHour: 9, closingHour: 13 }}
      booked={[{ hour: 11, mine: false }]}
      date="2026-12-11"
      now={{ date: '2026-12-11', hour: 9 }}
      selected={[]}
      onSelect={onSelect}
    />,
  );
  expect(screen.getByRole('button', { name: /09:00/ }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: /11:00/ }).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /10:00/ }));
  expect(onSelect).toHaveBeenCalledWith(10);
});
