import "./operation-banner.css";

/** An illustrative, text-free companion to the live operation figures. */
export function OperationBanner() {
  return (
    <div className="operation-illustration" role="img" aria-label="Ilustração animada da equipe e do percurso do pedido, da cozinha à entrega">
      <div className="operation-illustration__art" />
      <div className="operation-illustration__shade" />
      <div className="operation-illustration__route" aria-hidden="true">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <path className="operation-illustration__track" d="M 20 55 C 100 55 100 42 165 42 S 270 64 330 56 S 430 39 490 50 S 590 67 650 53 S 760 37 820 48 S 920 63 980 45" />
          <path className="operation-illustration__flow" d="M 20 55 C 100 55 100 42 165 42 S 270 64 330 56 S 430 39 490 50 S 590 67 650 53 S 760 37 820 48 S 920 63 980 45" />
          {[20,180,340,500,660,820,980].map((x, i) => <circle key={x} className="operation-illustration__spark" cx={x} cy={[55,43,55,51,51,48,45][i]} r="3.5" style={{animationDelay:`${i * .42}s`}} />)}
        </svg>
      </div>
    </div>
  );
}
