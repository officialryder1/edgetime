const POINTS = [
  { h: 'Registration & entries', p: 'Athletes and clubs sign up online and pay in one place.' },
  { h: 'Start lists & seeding', p: 'Schedules, heats and start lists generated from your entries.' },
  { h: 'Live results', p: 'Track timing and field results streamed to athletes and fans in real time.' },
  { h: 'One hub', p: 'Organizers, officials, athletes and fans on the same platform.' },
]

export default function Home() {
  return (
    <div className="page">
      <section className="hero-section">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hero-img" src="./hero-track.jpg" alt="Sprinters at the starting line on a running track" />
        <div className="shade" />
        <header className="top">
          <span className="wordmark">EDGETIME</span>
        </header>
        <div className="hero">
          <h1>The platform behind<br />the finish line.</h1>
          <p>Any successful track &amp; field competition involves great athletic performances, but just as importantly, the effective behind-the-scenes management of the competition.</p>
        </div>
      </section>

      <section className="platform">
        <p className="kicker">WHAT EDGETIME DOES</p>
        <div className="points">
          {POINTS.map((pt) => (
            <div className="point" key={pt.h}>
              <h3>{pt.h}</h3>
              <p>{pt.p}</p>
            </div>
          ))}
        </div>
        <a className="cta" href="mailto:premauxedgetime@gmail.com?subject=Early%20access%20-%20EdgeTime">Request early access</a>
      </section>

      <footer className="foot">© {new Date().getFullYear()} EdgeTime</footer>
    </div>
  )
}
