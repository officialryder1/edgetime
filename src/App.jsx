import hero from './assets/hero-runner.jpg'

export default function App() {
  return (
    <div className="page">
      <img className="hero-img" src={hero} alt="Runner on an open road in early morning light" />
      <div className="shade" />
      <header className="top">
        <span className="wordmark">EDGETIME</span>
      </header>
      <main className="hero">
        <h1>Every second<br />on the road.</h1>
        <p>Any successful track &amp; field competition involves great athletic performances, but just as importantly, the effective behind-the-scenes management of the competition.</p>
      </main>
    </div>
  )
}
