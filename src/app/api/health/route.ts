export async function GET() {
  return Response.json({
    success: true,
    service: "dreamjobtracker",
    timestamp: new Date().toISOString(),
  });
}
