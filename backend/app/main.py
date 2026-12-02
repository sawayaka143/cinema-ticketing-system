from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    admin,
    admin_halls,
    admin_posters,
    admin_sales,
    bookings,
    cards,
    catalog,
    checkin,
    fake_kaspi,
    me,
    staff_bookings,
    system,
)
from app.config import get_settings

app = FastAPI(title="Cinema Ticketing API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Every router is mounted under /api. Add new routers here.
app.include_router(system.router, prefix="/api")
app.include_router(me.router, prefix="/api")
app.include_router(cards.router, prefix="/api")
app.include_router(catalog.router, prefix="/api")
app.include_router(bookings.router, prefix="/api")
app.include_router(checkin.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(admin_halls.router, prefix="/api")
app.include_router(admin_sales.router, prefix="/api")
app.include_router(admin_posters.router, prefix="/api")
app.include_router(staff_bookings.router, prefix="/api")
app.include_router(fake_kaspi.router, prefix="/api")
