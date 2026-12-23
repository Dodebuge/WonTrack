from fastapi import FastAPI

app = FastAPI(
    title="MyTrack stats",
    docs_url="/stats/docs",
    redoc_url=None,
    openapi_url="/stats/openapi.json",
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "UP"}
