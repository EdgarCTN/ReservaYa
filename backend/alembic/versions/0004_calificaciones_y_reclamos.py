"""calificaciones y reclamos

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('calificaciones',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('reserva_id', sa.Integer(), nullable=False),
    sa.Column('puntuacion', sa.Integer(), nullable=False),
    sa.Column('comentario', sa.String(length=500), server_default='', nullable=False),
    sa.Column('creado_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('puntuacion BETWEEN 1 AND 5', name=op.f('ck_calificaciones_puntuacion')),
    sa.ForeignKeyConstraint(['reserva_id'], ['reservas.id'], name=op.f('fk_calificaciones_reserva_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_calificaciones')),
    sa.UniqueConstraint('reserva_id', name=op.f('uq_calificaciones_reserva_id'))
    )
    op.create_table('reclamos',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('reserva_id', sa.Integer(), nullable=True),
    sa.Column('asunto', sa.String(length=120), nullable=False),
    sa.Column('mensaje', sa.Text(), nullable=False),
    sa.Column('respuesta', sa.Text(), nullable=True),
    sa.Column('resuelto_en', sa.DateTime(timezone=True), nullable=True),
    sa.Column('creado_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['reserva_id'], ['reservas.id'], name=op.f('fk_reclamos_reserva_id')),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], name=op.f('fk_reclamos_usuario_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_reclamos'))
    )
    op.create_index(op.f('ix_reclamos_reserva_id'), 'reclamos', ['reserva_id'], unique=False)
    op.create_index(op.f('ix_reclamos_usuario_id'), 'reclamos', ['usuario_id'], unique=False)
    op.add_column('espacios', sa.Column('motivo_rechazo', sa.String(length=200), nullable=True))


def downgrade() -> None:
    op.drop_column('espacios', 'motivo_rechazo')
    op.drop_index(op.f('ix_reclamos_usuario_id'), table_name='reclamos')
    op.drop_index(op.f('ix_reclamos_reserva_id'), table_name='reclamos')
    op.drop_table('reclamos')
    op.drop_table('calificaciones')
