import { photoCredits } from "../data/photo-credits";

/** Open licences ask for the author, the licence and a link to the original. Uploaded photos have no entry. */
export default function PhotoCredit({ url }) {
  const credit = photoCredits[url];
  if (!credit) return null;
  return (
    <span className="photo-credit">
      Photo: <a href={credit.source} rel="noreferrer" target="_blank">{credit.author}</a>,{" "}
      {credit.licenceUrl ? <a href={credit.licenceUrl} rel="noreferrer" target="_blank">{credit.licence}</a> : credit.licence}
    </span>
  );
}
