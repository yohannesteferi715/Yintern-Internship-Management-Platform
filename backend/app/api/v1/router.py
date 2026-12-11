"""Central v1 router assembling all subsystem API routers."""

from fastapi import APIRouter

from app.api.v1.routes.admin_institutions import router as admin_institutions_router
from app.api.v1.routes.admin_users import router as admin_users_router
from app.api.v1.routes.auth import router as auth_router
from app.api.v1.routes.health import router as health_router
from app.api.v1.routes.institutions import router as institutions_router
from app.api.v1.routes.organization import router as organization_router
from app.api.v1.routes.student import router as student_router
from app.api.v1.routes.university import router as university_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(admin_users_router)
api_router.include_router(admin_institutions_router)
api_router.include_router(institutions_router)
api_router.include_router(university_router)
api_router.include_router(organization_router)
api_router.include_router(student_router)
