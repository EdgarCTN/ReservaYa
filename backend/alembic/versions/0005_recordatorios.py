"""Recordatorios enviados, para no repetirlos."""

import sqlalchemy as sa
from alembic import op

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'recordatorios',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('reserva_id', sa.Integer(), nullable=False),
        sa.Column('tipo', sa.String(20), nullable=False),
        sa.Column('inicio', sa.DateTime(timezone=True), nullable=False),
        sa.Column('enviado_en', sa.DateTime(timezone=True), server_default=sa.func.now(),
                  nullable=False),
        sa.ForeignKeyConstraint(['reserva_id'], ['reservas.id'],
                                name='fk_recordatorios_reserva_id', ondelete='CASCADE'),
        sa.UniqueConstraint('reserva_id', 'tipo', 'inicio', name='uq_recordatorios_reserva_id'),
    )


def downgrade() -> None:
    op.drop_table('recordatorios')
