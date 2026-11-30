export const chapters = [
  { id: 'granja', title: 'La granja', range: 'Hasta $1,000', stops: [
    { title: 'El granero', goal: 'Empieza tu viaje', description: 'Tu aventura empieza con un puesto junto al camino y algo que vender.', reward: 'Avatar de granjero' },
    { title: 'Mi primera venta', goal: 'Registra tu primera reventa', description: 'Tu primer comprador se marcha con su pedido y tú te quedas con tu primera moneda.', reward: 'Camisa nueva y trofeo Mi primera moneda' },
    { title: 'La encrucijada', profitGoal: 250, description: 'Los viajeros que pasan junto a la granja ya conocen tu puesto.', reward: 'Morral de viajero' },
    { title: 'El puente del trueque', profitGoal: 500, description: 'Cruza el río y pon a prueba lo que has aprendido sobre negociar.', reward: 'Insignia Buen trato' },
  ] },
  { id: 'pueblo', title: 'Mercado del pueblo', range: '$1,000 a $5,000', stops: [
    { title: 'Tu lugar en la feria', profitGoal: 1000, description: 'La feria del pueblo te reserva un rincón bajo un toldo de tela.', reward: 'Chaleco de feriante' },
    { title: 'La mesa de madera', profitGoal: 2000, description: 'Ya puedes montar un puesto con espacio para mostrar todos tus productos.', reward: 'Broche del pueblo' },
    { title: 'Un nombre en la plaza', profitGoal: 3500, description: 'Los vecinos empiezan a buscarte cuando vuelven a la feria.', reward: 'Fondo Mercado del pueblo' },
    { title: 'La caravana', profitGoal: 4500, description: 'Una caravana se ofrece a llevarte por el camino hacia la ciudad amurallada.', reward: 'Morral de mercader' },
  ] },
  { id: 'puertas', title: 'A las puertas de la ciudad', range: '$5,000 a $10,000', stops: [
    { title: 'El camino a la muralla', profitGoal: 5000, description: 'La muralla aparece en el horizonte. Por ahora, tu puesto sigue del lado de afuera.', reward: 'Capa de viajero' },
    { title: 'La fila de mercaderes', profitGoal: 6500, description: 'Mientras esperas fuera de la ciudad, conoces a otros viajeros que traen mercancía.', reward: 'Insignia de la caravana' },
    { title: 'El puente levadizo', profitGoal: 8000, description: 'El guardia revisa tus cajas junto al puente. Aún te falta el permiso para entrar.', reward: 'Fondo A las puertas de la ciudad' },
    { title: 'El sello de entrada', profitGoal: 9000, description: 'Con el sello en mano te preparas para cruzar la puerta rumbo al barrio comerciante.', reward: 'Sello de entrada' },
  ] },
  { id: 'barrio', title: 'Mercado de barrio', range: '$10,000 a $20,000', stops: [
    { title: 'Primer puesto en la ciudad', profitGoal: 10000, description: 'Cruzas la puerta y consigues un puesto entre los talleres y las tiendas de segunda mano.', reward: 'Chaleco de comerciante' },
    { title: 'El callejón de los hallazgos', profitGoal: 12500, description: 'Aprendes a reconocer piezas con potencial entre las cajas del mercado.', reward: 'Lupa de mercader' },
    { title: 'La feria de segunda mano', profitGoal: 15000, description: 'Tu puesto destaca en el barrio por el cuidado con el que presentas cada artículo.', reward: 'Fondo Mercado de barrio' },
    { title: 'La recomendación del gremio', profitGoal: 17500, description: 'Una comerciante del barrio te recomienda para entrar al mercado premium.', reward: 'Insignia del gremio' },
  ] },
  { id: 'premium', title: 'Mercado premium', range: '$20,000 a $35,000', stops: [
    { title: 'Bajo los faroles morados', profitGoal: 20000, description: 'Se abre el mercado premium y encuentras tu puesto bajo los faroles del paseo.', reward: 'Capa del mercado premium' },
    { title: 'La galería de los maestros', profitGoal: 25000, description: 'Ya presentas tu mercancía en la galería donde exponen los mejores comerciantes.', reward: 'Fondo Mercado premium' },
    { title: 'La torre de los tratos', profitGoal: 30000, description: 'Desde el observatorio puedes ver el camino que recorriste desde la granja.', reward: 'Bastón de aprendiz' },
    { title: 'El permiso del gremio', profitGoal: 33000, description: 'Los comerciantes del paseo te recomiendan ante el gremio del reino.', reward: 'Carta de recomendación del mercado premium' },
  ] },
  { id: 'guild', title: 'Salón del gremio', range: '$35,000 a $45,000', stops: [
    { title: 'El sello del gremio', profitGoal: 35000, description: 'Los mercaderes del reino te reciben en su salón y te entregan un asiento en la mesa.', reward: 'Traje del gremio y sello de bronce' },
    { title: 'La mesa de acuerdos', profitGoal: 37500, description: 'Negocias tu primer trato con un proveedor del gremio.', reward: 'Broche de la balanza' },
    { title: 'El libro de cuentas', profitGoal: 40000, description: 'Llevas tus cuentas al día y ya sabes qué tratos valen el viaje.', reward: 'Fondo Salón del gremio' },
    { title: 'La carta del puerto', profitGoal: 42500, description: 'Te encomiendan un cargamento para el puerto del río.', reward: 'Carta de embarque' },
  ] },
  { id: 'port', title: 'Puerto de los faroles', range: '$45,000 a $55,000', stops: [
    { title: 'El primer embarque', profitGoal: 45000, description: 'Tu mercancía toma el río rumbo a otros mercados.', reward: 'Abrigo de comerciante fluvial' },
    { title: 'El almacén del muelle', profitGoal: 47500, description: 'Consigues espacio para recibir lotes sin llenar tu puesto.', reward: 'Llave del almacén' },
    { title: 'La ruta del río', profitGoal: 50000, description: 'Un capitán te reserva espacio para llevar tus mejores piezas a la capital.', reward: 'Fondo Puerto de los faroles' },
    { title: 'El envío de la corte', profitGoal: 52500, description: 'Una caja bien preparada llega a manos del encargado de la subasta real.', reward: 'Pase de la subasta' },
  ] },
  { id: 'auction', title: 'Galería de la subasta real', range: '$55,000 a $70,000', stops: [
    { title: 'El estrado de la subasta', profitGoal: 55000, description: 'Presentas un lote ante los compradores de la corte.', reward: 'Chaqueta de subastador' },
    { title: 'La primera puja', profitGoal: 60000, description: 'La sala levanta sus paletas y tu primer lote encuentra comprador.', reward: 'Paleta de cobre' },
    { title: 'El lote de honor', profitGoal: 65000, description: 'Tu selección ocupa el lugar principal de la galería.', reward: 'Fondo Galería de la subasta real' },
    { title: 'Invitación al observatorio', profitGoal: 67500, description: 'El observatorio quiere conocer tu forma de elegir y valorar los lotes.', reward: 'Invitación de latón' },
  ] },
  { id: 'tower', title: 'Observatorio de los tratos', range: '$70,000 a $85,000', stops: [
    { title: 'La biblioteca del observatorio', profitGoal: 70000, description: 'En la torre encuentras registros de rutas y tratos de todo el reino.', reward: 'Capa corta de aprendiz del observatorio' },
    { title: 'El mapa de las rutas', profitGoal: 75000, description: 'Dibujas tus propias rutas entre mercados y aprendes cuándo conviene volver.', reward: 'Mapa de las rutas comerciales' },
    { title: 'El anillo de latón', profitGoal: 80000, description: 'El observador te deja usar su mesa para planear el siguiente intercambio.', reward: 'Fondo Observatorio de los tratos' },
    { title: 'La puerta de la cima', profitGoal: 82500, description: 'Con tu mapa listo, subes la última escalera hacia la ciudadela.', reward: 'Llave de la cima' },
  ] },
  { id: 'keep', title: 'Ciudadela del Mago Revendedor', range: '$85,000 a $100,000', showcaseAtEnd: true, stops: [
    { title: 'La terraza del reino', profitGoal: 85000, description: 'Desde la terraza alcanzas a ver los mercados que quedaron atrás.', reward: 'Insignia de la ciudadela' },
    { title: 'El gran intercambio', profitGoal: 90000, description: 'Mercaderes de todas las rutas se reúnen para cerrar el mejor trato de la temporada.', reward: 'Fondo Ciudadela del Mago Revendedor' },
    { title: 'El último sello', profitGoal: 95000, description: 'Tu libro de cuentas recibe el último sello antes de presentarse ante el consejo.', reward: 'Sello de la cima' },
    { title: 'Mago Revendedor', profitGoal: 100000, description: 'El consejo reconoce el camino que empezó con tu primera venta. El título y su bastón ya son tuyos.', reward: 'Túnica, bastón de moneda y trofeo Mago Revendedor' },
  ] },
];

export const stations = chapters.flatMap(chapter => chapter.stops);

export function getStoryLevel(rows, profitInCents) {
  const resaleLots = new Set(rows.filter(row => row.type === 'purchase').map(row => row.id));
  if (!rows.some(row => row.type === 'sale' && resaleLots.has(row.ref))) return 1;
  const milestoneIndex = stations.findLastIndex(station =>
    station.profitGoal != null && profitInCents >= station.profitGoal * 100);
  return Math.max(2, milestoneIndex + 1);
}
