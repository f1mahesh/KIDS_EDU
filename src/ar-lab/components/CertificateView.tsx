import { Printer, Star } from 'lucide-react'

interface Props {
  title: string
  name: string
  stars: number
  date: string
}

export function CertificateView({ title, name, stars, date }: Props) {
  return <>
    <section className="certificate">
      <img src="./ar-lab.svg" width="64" height="64" alt="" />
      <h2 id="dialog-title">{title}</h2>
      <p>Awarded to</p>
      <strong dir="auto">{name || 'Our explorer'}</strong>
      <div className="stars"><Star/><Star size={36}/><Star/></div>
      <b>{stars} stars earned</b>
      <p>For completing all three missions</p>
      <time dateTime={date}>{new Date(date).toLocaleDateString('en-US',{dateStyle:'long'})}</time>
      <footer>PlaySpark AR Lab</footer>
    </section>
    <button className="primary" onClick={() => window.print()}><Printer size={22}/> Print certificate</button>
  </>
}
