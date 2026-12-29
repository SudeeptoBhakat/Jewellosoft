const steps = [
  { icon: 'fa-download', title: 'Install', text: 'Download and run in minutes.' },
  { icon: 'fa-shop', title: 'Set up shop', text: 'Add name, GST and logo.' },
  { icon: 'fa-boxes-stacked', title: 'Add stock', text: 'Items with weight and purity.' },
  { icon: 'fa-receipt', title: 'Start billing', text: 'Pick items and print.' },
  { icon: 'fa-chart-column', title: 'Check reports', text: 'Sales, GST and stock.' }
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="hiw-section alt-bg">
      <div className="container">
        <div className="steps-layout">
          <div className="section-header" data-reveal="">
            <p className="section-kicker">Getting started</p>
            <h2 className="section-title">Ready in minutes</h2>
            <p className="section-body">From install to your first bill, the same day.</p>
          </div>

          <div className="steps-list">
            {steps.map((step, idx) => (
              <div
                className="step-item"
                key={step.title}
                data-reveal=""
                style={{ transitionDelay: `${idx * 50}ms` }}
              >
                <span className="step-icon" aria-hidden="true">
                  <i className={`fa-solid ${step.icon}`}></i>
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
