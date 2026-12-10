"""Central v1 router assembling all subsystem API routers."""

from fastapi import APIRouter

from app.api.v1.routes.health import router as health_router

api_router = APIRouter()
api_router.include_router(health_router)
