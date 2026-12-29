const points = [
  { icon: 'fa-database', title: 'Stored locally', text: 'Local database on your PC.' },
  { icon: 'fa-eye-slash', title: 'No sharing', text: 'We cannot see your records.' },
  { icon: 'fa-key', title: 'Password protected', text: 'Staff access under control.' }
];

export default function Security() {
  return (
    <section className="security-section" id="security">
      <div className="container">
        <div className="split-layout">
          <div className="section-header" data-reveal="">
            <p className="section-kicker">Security and privacy</p>
            <h2 className="section-title">Your data stays with you</h2>
            <p className="section-body">Everything is saved on your computer.</p>
          </div>

          <div className="security-points">
            {points.map((point, idx) => (
              <div
                className="security-point"
                key={point.title}
                data-reveal=""
                style={{ transitionDelay: `${idx * 60}ms` }}
              >
                <span className="split-icon" aria-hidden="true">
                  <i className={`fa-solid ${point.icon}`}></i>
                </span>
                <div>
                  <h3>{point.title}</h3>
                  <p>{point.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
