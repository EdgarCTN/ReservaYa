"""modelo inicial

Revision ID: 0001
Revises: 
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql
revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Permite usar "=" dentro de un índice GiST, necesario para las restricciones EXCLUDE
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")

    op.create_table('categorias',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('nombre', sa.String(length=80), nullable=False),
    sa.Column('slug', sa.String(length=80), nullable=False),
    sa.Column('esquema_atributos', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
    sa.Column('activa', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_categorias')),
    sa.UniqueConstraint('nombre', name=op.f('uq_categorias_nombre')),
    sa.UniqueConstraint('slug', name=op.f('uq_categorias_slug'))
    )
    op.create_table('usuarios',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('nombre', sa.String(length=120), nullable=False),
    sa.Column('correo', sa.String(length=254), nullable=False),
    sa.Column('clave_hash', sa.String(length=255), nullable=False),
    sa.Column('rol', sa.String(length=20), server_default='cliente', nullable=False),
    sa.Column('activo', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('dueno_aprobado', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('creado_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("rol IN ('cliente', 'dueno', 'admin')", name=op.f('ck_usuarios_rol')),
    sa.CheckConstraint('correo = lower(correo)', name=op.f('ck_usuarios_correo_minusculas')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_usuarios')),
    sa.UniqueConstraint('correo', name=op.f('uq_usuarios_correo'))
    )
    op.create_table('espacios',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('dueno_id', sa.Integer(), nullable=False),
    sa.Column('categoria_id', sa.Integer(), nullable=False),
    sa.Column('nombre', sa.String(length=120), nullable=False),
    sa.Column('descripcion', sa.Text(), nullable=False),
    sa.Column('distrito', sa.String(length=80), nullable=False),
    sa.Column('direccion', sa.String(length=200), nullable=False),
    sa.Column('capacidad', sa.Integer(), nullable=False),
    sa.Column('precio_hora', sa.Numeric(precision=10, scale=2), nullable=False),
    sa.Column('atributos', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
    sa.Column('servicios', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
    sa.Column('normas', sa.Text(), server_default='', nullable=False),
    sa.Column('estado', sa.String(length=20), server_default='pendiente', nullable=False),
    sa.Column('creado_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("estado IN ('pendiente', 'aprobado', 'rechazado')", name=op.f('ck_espacios_estado')),
    sa.CheckConstraint('capacidad > 0', name=op.f('ck_espacios_capacidad')),
    sa.CheckConstraint('precio_hora > 0', name=op.f('ck_espacios_precio')),
    sa.ForeignKeyConstraint(['categoria_id'], ['categorias.id'], name=op.f('fk_espacios_categoria_id')),
    sa.ForeignKeyConstraint(['dueno_id'], ['usuarios.id'], name=op.f('fk_espacios_dueno_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_espacios'))
    )
    op.create_index(op.f('ix_espacios_categoria_id'), 'espacios', ['categoria_id'], unique=False)
    op.create_index(op.f('ix_espacios_distrito'), 'espacios', ['distrito'], unique=False)
    op.create_index(op.f('ix_espacios_dueno_id'), 'espacios', ['dueno_id'], unique=False)
    op.create_table('bloqueos',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('espacio_id', sa.Integer(), nullable=False),
    sa.Column('inicio', sa.DateTime(timezone=True), nullable=False),
    sa.Column('fin', sa.DateTime(timezone=True), nullable=False),
    sa.Column('motivo', sa.String(length=200), server_default='', nullable=False),
    sa.CheckConstraint('fin > inicio', name=op.f('ck_bloqueos_fechas')),
    sa.ForeignKeyConstraint(['espacio_id'], ['espacios.id'], name=op.f('fk_bloqueos_espacio_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_bloqueos'))
    )
    op.create_index(op.f('ix_bloqueos_espacio_id'), 'bloqueos', ['espacio_id'], unique=False)
    op.create_table('fotos',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('espacio_id', sa.Integer(), nullable=False),
    sa.Column('ruta', sa.String(length=300), nullable=False),
    sa.Column('orden', sa.Integer(), server_default=sa.text('0'), nullable=False),
    sa.ForeignKeyConstraint(['espacio_id'], ['espacios.id'], name=op.f('fk_fotos_espacio_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_fotos'))
    )
    op.create_index(op.f('ix_fotos_espacio_id'), 'fotos', ['espacio_id'], unique=False)
    op.create_table('franjas_precio',
    sa.Column('precio_hora', sa.Numeric(precision=10, scale=2), nullable=False),
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('espacio_id', sa.Integer(), nullable=False),
    sa.Column('dia_semana', sa.Integer(), nullable=False),
    sa.Column('hora_inicio', sa.Integer(), nullable=False),
    sa.Column('hora_fin', sa.Integer(), nullable=False),
    postgresql.ExcludeConstraint((sa.column('espacio_id'), '='), (sa.column('dia_semana'), '='), (sa.text('int4range(hora_inicio, hora_fin)'), '&&'), using='gist', name='ex_franjas_precio_sin_cruces'),
    sa.CheckConstraint('dia_semana BETWEEN 0 AND 6', name=op.f('ck_franjas_precio_dia')),
    sa.CheckConstraint('hora_inicio >= 0 AND hora_fin <= 24 AND hora_inicio < hora_fin', name=op.f('ck_franjas_precio_horas')),
    sa.CheckConstraint('precio_hora > 0', name=op.f('ck_franjas_precio_precio')),
    sa.ForeignKeyConstraint(['espacio_id'], ['espacios.id'], name=op.f('fk_franjas_precio_espacio_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_franjas_precio'))
    )
    op.create_table('horarios',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('espacio_id', sa.Integer(), nullable=False),
    sa.Column('dia_semana', sa.Integer(), nullable=False),
    sa.Column('hora_inicio', sa.Integer(), nullable=False),
    sa.Column('hora_fin', sa.Integer(), nullable=False),
    postgresql.ExcludeConstraint((sa.column('espacio_id'), '='), (sa.column('dia_semana'), '='), (sa.text('int4range(hora_inicio, hora_fin)'), '&&'), using='gist', name='ex_horarios_sin_cruces'),
    sa.CheckConstraint('dia_semana BETWEEN 0 AND 6', name=op.f('ck_horarios_dia')),
    sa.CheckConstraint('hora_inicio >= 0 AND hora_fin <= 24 AND hora_inicio < hora_fin', name=op.f('ck_horarios_horas')),
    sa.ForeignKeyConstraint(['espacio_id'], ['espacios.id'], name=op.f('fk_horarios_espacio_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_horarios'))
    )
    op.create_table('reservas',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('espacio_id', sa.Integer(), nullable=False),
    sa.Column('cliente_id', sa.Integer(), nullable=True),
    sa.Column('nombre_contacto', sa.String(length=120), nullable=True),
    sa.Column('presencial', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('inicio', sa.DateTime(timezone=True), nullable=False),
    sa.Column('fin', sa.DateTime(timezone=True), nullable=False),
    sa.Column('estado', sa.String(length=20), server_default='pendiente_pago', nullable=False),
    sa.Column('precio_total', sa.Numeric(precision=10, scale=2), nullable=False),
    sa.Column('vence_en', sa.DateTime(timezone=True), nullable=True),
    sa.Column('creado_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    postgresql.ExcludeConstraint((sa.column('espacio_id'), '='), (sa.text("tstzrange(inicio, fin, '[)')"), '&&'), where=sa.text("estado IN ('pendiente_pago', 'en_revision', 'confirmada')"), using='gist', name='ex_reservas_sin_cruces'),
    sa.CheckConstraint("estado <> 'pendiente_pago' OR vence_en IS NOT NULL", name=op.f('ck_reservas_vencimiento')),
    sa.CheckConstraint("estado IN ('pendiente_pago', 'en_revision', 'confirmada', 'rechazada', 'cancelada', 'vencida')", name=op.f('ck_reservas_estado')),
    sa.CheckConstraint('cliente_id IS NOT NULL OR nombre_contacto IS NOT NULL', name=op.f('ck_reservas_titular')),
    sa.CheckConstraint('fin > inicio', name=op.f('ck_reservas_fechas')),
    sa.CheckConstraint('precio_total >= 0', name=op.f('ck_reservas_precio')),
    sa.ForeignKeyConstraint(['cliente_id'], ['usuarios.id'], name=op.f('fk_reservas_cliente_id')),
    sa.ForeignKeyConstraint(['espacio_id'], ['espacios.id'], name=op.f('fk_reservas_espacio_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_reservas'))
    )
    op.create_index(op.f('ix_reservas_cliente_id'), 'reservas', ['cliente_id'], unique=False)
    op.create_index(op.f('ix_reservas_espacio_id'), 'reservas', ['espacio_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_reservas_espacio_id'), table_name='reservas')
    op.drop_index(op.f('ix_reservas_cliente_id'), table_name='reservas')
    op.drop_table('reservas')
    op.drop_table('horarios')
    op.drop_table('franjas_precio')
    op.drop_index(op.f('ix_fotos_espacio_id'), table_name='fotos')
    op.drop_table('fotos')
    op.drop_index(op.f('ix_bloqueos_espacio_id'), table_name='bloqueos')
    op.drop_table('bloqueos')
    op.drop_index(op.f('ix_espacios_dueno_id'), table_name='espacios')
    op.drop_index(op.f('ix_espacios_distrito'), table_name='espacios')
    op.drop_index(op.f('ix_espacios_categoria_id'), table_name='espacios')
    op.drop_table('espacios')
    op.drop_table('usuarios')
    op.drop_table('categorias')
