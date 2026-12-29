const reasons = [
  { icon: 'fa-gem', title: 'Built for jewellery', desc: 'Weight, purity and making charges.' },
  { icon: 'fa-laptop', title: 'Works offline', desc: 'No internet needed.' },
  { icon: 'fa-shield-halved', title: 'Data stays local', desc: 'Saved on your computer.' },
  { icon: 'fa-graduation-cap', title: 'Easy to learn', desc: 'Start billing the same day.' },
  { icon: 'fa-sliders', title: 'Less clutter', desc: 'Only the fields you need.' },
  { icon: 'fa-headset', title: 'Real support', desc: 'Talk to the developer.' }
];

export default function Why() {
  return (
    <section className="why-section" id="why">
      <div className="container">
        <div className="section-header" data-reveal="">
          <p className="section-kicker">Why JewelloSoft</p>
          <h2 className="section-title">Simple and reliable</h2>
          <p className="section-body">Made to be quick to learn and easy to trust.</p>
        </div>

        <div className="why-grid">
          {reasons.map((item, idx) => (
            <div
              className="why-card"
              key={item.title}
              data-reveal=""
              style={{ transitionDelay: `${idx * 50}ms` }}
            >
              <span className="why-icon" aria-hidden="true">
                <i className={`fa-solid ${item.icon}`}></i>
              </span>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
