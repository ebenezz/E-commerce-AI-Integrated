from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Message, Notification, User

router = APIRouter(prefix="/api/messages", tags=["messages"])


class MessageCreate(BaseModel):
    receiver_id: int
    product_id: Optional[int] = None
    content: str = Field(min_length=1, max_length=2000)


class MessageOut(BaseModel):
    id: int
    sender_id: int
    receiver_id: int
    product_id: Optional[int] = None
    content: str
    created_at: str


class ThreadOut(BaseModel):
    other_user_id: int
    other_user_name: str
    other_user_role: str
    last_message: str
    last_at: str


@router.get("/threads", response_model=list[ThreadOut])
def get_threads(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msgs = (
        db.query(Message)
        .filter(or_(Message.sender_id == current_user.id, Message.receiver_id == current_user.id))
        .order_by(Message.created_at.desc())
        .all()
    )
    seen = {}
    for m in msgs:
        other_id = m.receiver_id if m.sender_id == current_user.id else m.sender_id
        if other_id not in seen:
            other = db.query(User).filter(User.id == other_id).first()
            if other:
                seen[other_id] = ThreadOut(
                    other_user_id=other.id,
                    other_user_name=other.store_name or other.full_name,
                    other_user_role=other.role.value,
                    last_message=m.content,
                    last_at=m.created_at.isoformat(),
                )
    return list(seen.values())


@router.get("/{other_user_id}", response_model=list[MessageOut])
def get_conversation(
    other_user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msgs = (
        db.query(Message)
        .filter(
            or_(
                (Message.sender_id == current_user.id) & (Message.receiver_id == other_user_id),
                (Message.sender_id == other_user_id) & (Message.receiver_id == current_user.id),
            )
        )
        .order_by(Message.created_at.asc())
        .all()
    )
    return [
        MessageOut(
            id=m.id,
            sender_id=m.sender_id,
            receiver_id=m.receiver_id,
            product_id=m.product_id,
            content=m.content,
            created_at=m.created_at.isoformat(),
        )
        for m in msgs
    ]


@router.post("", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
def send_message(
    payload: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    receiver = db.query(User).filter(User.id == payload.receiver_id).first()
    if not receiver:
        raise HTTPException(status_code=404, detail="Recipient not found")

    msg = Message(
        sender_id=current_user.id,
        receiver_id=payload.receiver_id,
        product_id=payload.product_id,
        content=payload.content,
    )
    db.add(msg)
    db.add(
        Notification(
            user_id=payload.receiver_id,
            title=f"New message from {current_user.full_name}",
            body=payload.content[:120],
        )
    )
    db.commit()
    db.refresh(msg)
    return MessageOut(
        id=msg.id,
        sender_id=msg.sender_id,
        receiver_id=msg.receiver_id,
        product_id=msg.product_id,
        content=msg.content,
        created_at=msg.created_at.isoformat(),
    )
