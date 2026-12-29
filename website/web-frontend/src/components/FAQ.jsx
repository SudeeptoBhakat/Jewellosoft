import { useState } from 'react';

const faqList = [
  {
    id: 'faq1',
    q: 'Does it work offline?',
    a: 'Yes. JewelloSoft runs fully offline on Windows.'
  },
  {
    id: 'faq2',
    q: 'Can I customise invoices?',
    a: 'Yes. Add your logo, choose charges and export PDFs.'
  },
  {
    id: 'faq3',
    q: 'Is my data safe?',
    a: 'Yes. Your records stay on your computer.'
  },
  {
    id: 'faq4',
    q: 'Is there a free plan?',
    a: 'Yes. The basic plan is free for small shops.'
  },
  {
    id: 'faq5',
    q: 'Does it support GST?',
    a: 'Yes. GST is calculated automatically.'
  },
  {
    id: 'faq6',
    q: 'Which Windows versions?',
    a: 'Windows 10 and 11. macOS is coming later.'
  }
];

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState(0);

  const toggleFAQ = (idx) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="faq-section alt-bg">
      <div className="container">
        <div className="faq-layout">
          <div className="faq-intro" data-reveal="">
            <p className="section-kicker">FAQ</p>
            <h2 className="section-title">Quick answers</h2>
            <p className="section-body">A few things to know before you start.</p>
            <a href="#feedback" className="text-link">
              Still have a question? Contact us
            </a>
          </div>

          <div className="faq-list" data-reveal="">
            {faqList.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div className={`faq-item ${isOpen ? 'is-open' : ''}`} key={item.id}>
                  <button
                    type="button"
                    className="faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => toggleFAQ(idx)}
                  >
                    <span>{item.q}</span>
                    <i className="fa-solid fa-chevron-down faq-chevron" aria-hidden="true"></i>
                  </button>
                  {isOpen && <div className="faq-answer">{item.a}</div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
