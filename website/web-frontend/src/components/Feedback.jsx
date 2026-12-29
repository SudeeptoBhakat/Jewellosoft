import { useState } from 'react';

export default function Feedback() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    feedback_type: '',
    message: ''
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.feedback_type || !formData.message) return;

    setLoading(true);
    try {
      const data = new FormData();
      data.append('name', formData.name);
      data.append('email', formData.email);
      data.append('feedback_type', formData.feedback_type);
      data.append('message', formData.message);
      data.append('_subject', `JewelloSoft Feedback — ${formData.feedback_type}`);
      data.append('_template', 'table');
      data.append('_captcha', 'false');

      const res = await fetch('https://formsubmit.co/ajax/sudeeptabhakat03@gmail.com', {
        method: 'POST',
        body: data
      });
      const resData = await res.json();
      if (resData.success === 'true' || resData.success === true) {
        setSubmitted(true);
      } else {
        throw new Error('Fallback required');
      }
    } catch {
      const subject = encodeURIComponent(`JewelloSoft Feedback — ${formData.feedback_type}`);
      const body = encodeURIComponent(
        `Name: ${formData.name}\nEmail: ${formData.email}\nFeedback Type: ${formData.feedback_type}\n\n${formData.message}`
      );
      window.location.href = `mailto:sudeeptabhakat03@gmail.com?subject=${subject}&body=${body}`;
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFormData({ name: '', email: '', feedback_type: '', message: '' });
    setSubmitted(false);
  };

  return (
    <section className="feedback-section" id="feedback">
      <div className="container">
        <div className="contact-layout">
          <div className="contact-info">
            <div className="section-header" data-reveal="">
              <p className="section-kicker">Contact</p>
              <h2 className="section-title">Questions, bugs or suggestions?</h2>
              <p className="section-body">
                Write to us directly. It reaches the developer.
              </p>
            </div>

            <div className="contact-details" data-reveal="">
              <div className="contact-item">
                <span className="split-icon" aria-hidden="true">
                  <i className="fa-solid fa-envelope"></i>
                </span>
                <div>
                  <span className="contact-label">Email</span>
                  <a href="mailto:sudeeptabhakat03@gmail.com">sudeeptabhakat03@gmail.com</a>
                </div>
              </div>
              <div className="contact-item">
                <span className="split-icon" aria-hidden="true">
                  <i className="fa-solid fa-phone"></i>
                </span>
                <div>
                  <span className="contact-label">Phone / WhatsApp</span>
                  <a href="tel:+919733248165">+91 97332 48165</a>
                </div>
              </div>
            </div>
          </div>

          <div className="feedback-card" data-reveal="">
            {!submitted ? (
              <form id="feedbackForm" onSubmit={handleSubmit}>
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="feedback-label" htmlFor="feedbackName">Your name</label>
                    <input
                      type="text"
                      id="feedbackName"
                      name="name"
                      className="feedback-input"
                      placeholder="e.g. Rajesh Kumar"
                      required
                      value={formData.name}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="feedback-label" htmlFor="feedbackEmail">Your email</label>
                    <input
                      type="email"
                      id="feedbackEmail"
                      name="email"
                      className="feedback-input"
                      placeholder="e.g. rajesh@example.com"
                      required
                      value={formData.email}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="feedback-label" htmlFor="feedbackType">Feedback type</label>
                  <select
                    id="feedbackType"
                    name="feedback_type"
                    className="feedback-input"
                    required
                    value={formData.feedback_type}
                    onChange={handleChange}
                  >
                    <option value="" disabled>Select a category…</option>
                    <option value="Bug Report">Bug report</option>
                    <option value="Feature Request">Feature request</option>
                    <option value="UI/UX Improvement">Interface suggestion</option>
                    <option value="Performance Issue">Performance issue</option>
                    <option value="General Feedback">General feedback</option>
                  </select>
                </div>

                <div className="mb-3">
                  <label className="feedback-label" htmlFor="feedbackMessage">Message</label>
                  <textarea
                    id="feedbackMessage"
                    name="message"
                    className="feedback-input"
                    rows="5"
                    required
                    placeholder="Tell us what happened or what you would like to see."
                    value={formData.message}
                    onChange={handleChange}
                  ></textarea>
                </div>

                <div className="feedback-actions">
                  <button type="submit" className="btn-primary-clean" disabled={loading}>
                    <span>{loading ? 'Sending…' : 'Send message'}</span>
                  </button>
                  <span className="form-note">Sent directly to our team.</span>
                </div>
              </form>
            ) : (
              <div className="feedback-success">
                <i className="fa-solid fa-circle-check feedback-success-icon" aria-hidden="true"></i>
                <h3>Thank you</h3>
                <p>Your message has been sent. We will get back to you soon.</p>
                <button type="button" className="btn-outline-clean" onClick={handleReset}>
                  Send another message
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
