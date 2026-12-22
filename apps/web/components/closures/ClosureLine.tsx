// Owns: the line beside a route that goes another way because of a closure (rule 6). Does not own: the sentence (closure-text.ts).
import { Construction } from 'lucide-react';
import './closures.css';

export const ClosureLine = ({ text }: { text: string }) => <p className="closure-line" role="status" data-testid="closure-line"><Construction aria-hidden="true" /><span>{text}</span></p>;
