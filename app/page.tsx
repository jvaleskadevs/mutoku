import { FarcasterMiniapp } from '@/components/FarcasterMiniapp';
import Sudoku from '@/components/Sudoku';

export default function Page() {
  return (
    <main className="stage">
      <FarcasterMiniapp />
      <Sudoku />
    </main>
  );
}
