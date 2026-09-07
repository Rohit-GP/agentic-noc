export default function NextSteps({ steps }) {
  return (
    <div className="next-steps">

      {steps.map((step, index) => (

        <div
          className="next-step"
          key={step}
        >

          <span className="step-number">
            {index + 1}.
          </span>

          <span>
            {step}
          </span>

        </div>

      ))}

    </div>
  );
}