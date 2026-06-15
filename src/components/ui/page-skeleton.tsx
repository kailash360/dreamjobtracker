type PageSkeletonProps = {
  cards?: number;
};

export function PageSkeleton({ cards = 4 }: PageSkeletonProps) {
  return (
    <div className="grid">
      <div className="grid grid-4">
        {Array.from({ length: cards }).map((_, index) => (
          <div key={index} className="skeleton" style={{ height: 100 }} />
        ))}
      </div>
      <div className="skeleton" style={{ height: 280 }} />
      <div className="skeleton" style={{ height: 180 }} />
    </div>
  );
}
