export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  return Response.json({
    success: true,
    filters: {
      company: searchParams.get("company"),
      location: searchParams.get("location"),
      score: searchParams.get("score"),
    },
    jobs: [],
  });
}
