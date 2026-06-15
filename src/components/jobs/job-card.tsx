type JobCardProps = {
  company: string;
  title: string;
  location: string;
  score: number;
  applyUrl: string;
};

export function JobCard({ company, title, location, score, applyUrl }: JobCardProps) {
  return (
    <article>
      <h3>{title}</h3>
      <p>{company}</p>
      <p>{location}</p>
      <p>Match Score: {score}</p>
      <a href={applyUrl} target="_blank" rel="noreferrer">
        Apply
      </a>
    </article>
  );
}
