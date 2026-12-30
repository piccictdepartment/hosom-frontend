import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { RecordTable } from '@/components/portal/secretariat-records';

it('sorts, pages and filters Secretariat records without losing their details', async () => {
  const user = userEvent.setup();
  const rows = ['Zoe', 'Ben', 'Amy'];
  render(<RecordTable label="Candidates" rows={rows} searchable size={2}
    rowKey={name => name} columns={[{ title: 'Name', value: name => name }]}
    details={name => <p>Details for {name}</p>} />);
  await user.click(screen.getByRole('button', {name:'Name'}));
  expect(screen.getByText('Amy')).toBeVisible();
  expect(screen.queryByText('Zoe')).toBeNull();
  await user.click(screen.getByText('Next'));
  await user.click(screen.getByText('View details'));
  expect(screen.getByText('Details for Zoe')).toBeVisible();
  await user.click(screen.getByText('Hide details'));
  expect(screen.queryByText('Details for Zoe')).toBeNull();
  await user.type(screen.getByRole('searchbox'), 'BEN');
  expect(screen.getByText('Ben')).toBeVisible();
  await user.type(screen.getByRole('searchbox'), 'x');
  expect(screen.getByText('No matching records.')).toBeVisible();
  expect(rows).toEqual(['Zoe', 'Ben', 'Amy']);
});
