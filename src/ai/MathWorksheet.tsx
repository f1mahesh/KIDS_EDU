import { mathAnswer, type MathProblem } from '../../ai-service/contracts/math';

export function MathWorksheet({ questions }: { questions: MathProblem[] }) {
  return <section className="ai-results ai-math-results" aria-labelledby="ai-math-heading">
    <div className="ai-results-bar">
      <h2 id="ai-math-heading">Your math worksheet</h2>
      <button type="button" className="ps-listen" onClick={() => window.print()}>Print A4</button>
    </div>
    <p>Solve each problem and write your answer on the line.</p>
    <ol className="ai-math-questions">
      {questions.map(({ left, right, operation }) => <li key={`${left}${operation}${right}`}>
        {left} {operation === '-' ? '−' : '+'} {right} = <span className="ai-math-blank" aria-label="blank" />
      </li>)}
    </ol>
    <details className="ai-math-answers">
      <summary>Answer key</summary>
      <ol>{questions.map((question) => <li key={`${question.left}${question.operation}${question.right}`}>{mathAnswer(question)}</li>)}</ol>
    </details>
  </section>;
}
