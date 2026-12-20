import { photoCredits } from "../../data/photo-credits";

export const metadata = { title: "Photo credits", description: "Authors and licences of the photos on Tour Salone." };

export default function PhotoCreditsPage() {
  return (
    <div className="places-page page-width">
      <h1>Photo credits</h1>
      <p className="places-intro">These photos are shared by their authors under open licences. They have been resized, and some are cropped on screen.</p>
      <ul className="credit-list">
        {Object.entries(photoCredits).map(([url, credit]) => (
          <li key={url}>
            <img alt="" loading="lazy" src={url} />
            <span>
              <a href={credit.source} rel="noreferrer" target="_blank">{credit.title}</a>
              <small>{credit.author}, {credit.licenceUrl ? <a href={credit.licenceUrl} rel="noreferrer" target="_blank">{credit.licence}</a> : credit.licence}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
