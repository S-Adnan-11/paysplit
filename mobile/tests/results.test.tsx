import { render, screen } from '@testing-library/react-native'
import { Breakdown } from '../src/results'
jest.mock('expo-router', () => ({ router: {} }))
jest.mock('../src/session', () => ({}))
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
jest.mock('lucide-react-native', () => ({}))
test.each([19000000, 5000000, 500000])(
  'shows server remainder %i without recomputing it',
  async (remainder) => {
    await render(
      <Breakdown
        item={{
          status: 'partial',
          remainder,
          transactions: [
            { status: 'pending', amount: 6000000 },
            { status: 'reversed', amount: 4000000 },
          ],
          skipped: [{ reason: 'Insufficient funds', requestedAmount: 3000000 }],
        }}
      />,
    )
    expect(screen.getByText(/pending.*60,000/)).toBeTruthy()
    expect(screen.getByText(/reversed.*40,000/)).toBeTruthy()
    expect(screen.getByText(/Skipped.*30,000/)).toBeTruthy()
    expect(screen.getByText(/Remaining/).props.children.join('')).toContain(
      ({ 19000000: '190,000', 5000000: '50,000', 500000: '5,000' } as Record<number, string>)[
        remainder
      ],
    )
  },
)
