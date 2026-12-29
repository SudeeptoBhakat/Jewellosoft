const pillars = [
  {
    icon: 'fa-receipt',
    title: 'Billing your way',
    desc: 'Show or hide any charge.'
  },
  {
    icon: 'fa-boxes-stacked',
    title: 'Stock that stays right',
    desc: 'Updates with every bill.'
  },
  {
    icon: 'fa-users',
    title: 'Customer ledger',
    desc: 'Dues and advances together.'
  },
  {
    icon: 'fa-shield-halved',
    title: 'Data on your PC',
    desc: 'No cloud needed.'
  }
];

export default function About() {
  return (
    <section className="about-section" id="about">
      <div className="container">
        <div className="about-grid">
          <div className="section-header" data-reveal="">
            <p className="section-kicker">Made for jewellers</p>
            <h2 className="section-title">Built for your counter</h2>
            <p className="section-body">
              Weight, purity, GST and making charges, handled the way your shop works.
            </p>
          </div>

          <div className="pillars-grid">
            {pillars.map((item, idx) => (
              <div
                className="pillar-card"
                key={item.title}
                data-reveal=""
                style={{ transitionDelay: `${idx * 60}ms` }}
              >
                <span className="pillar-icon" aria-hidden="true">
                  <i className={`fa-solid ${item.icon}`}></i>
                </span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
