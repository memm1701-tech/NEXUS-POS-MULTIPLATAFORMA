import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  StatusBar, 
  ActivityIndicator,
  Alert,
  TextInput,
  ScrollView,
  Keyboard
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';

const SERVIDOR_XEON_URL = 'http://68.168.218.147:4010';

// --- COMPONENTE: MENÚ DESPLEGABLE PERSONALIZADO ---
const CustomDropdown = ({ selectedValue, onValueChange, options, placeholder, disabled = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find(opt => opt.value === selectedValue);

  return (
    // LA MAGIA ESTÁ AQUÍ: Añadimos 'elevation' además de 'zIndex' para que no empuje nada y flote
    <View style={[{ marginBottom: 15, position: 'relative' }, isOpen ? { zIndex: 9999, elevation: 999 } : { zIndex: 1, elevation: 0 }]}>
      <TouchableOpacity 
        style={[styles.customDropdownButton, disabled && { backgroundColor: '#f1f5f9' }]} 
        onPress={() => !disabled && setIsOpen(!isOpen)}
        activeOpacity={disabled ? 1 : 0.8}
      >
        <Text style={{ color: selectedOption ? '#334155' : '#94a3b8', fontSize: 14 }} numberOfLines={1}>
          {selectedOption ? selectedOption.label : placeholder}
        </Text>
        <MaterialIcons name={isOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={24} color={disabled ? "#cbd5e1" : "#64748b"} />
      </TouchableOpacity>
      
      {isOpen && !disabled && (
        <View style={styles.customDropdownList}>
          <ScrollView nestedScrollEnabled={true} style={{ maxHeight: 150 }}>
            {options.map((opt, index) => (
              <TouchableOpacity 
                key={index}
                style={styles.customDropdownItem}
                onPress={() => {
                  onValueChange(opt.value);
                  setIsOpen(false);
                }}
              >
                <Text style={[
                  styles.customDropdownItemText,
                  selectedValue === opt.value && { color: '#1d4ed8', fontWeight: 'bold' }
                ]}>
                  {opt.label}
                </Text>
                {selectedValue === opt.value && (
                  <MaterialIcons name="check" size={18} color="#1d4ed8" />
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

export default function EntradaInventario({ onBack }) {
  const scrollViewRef = useRef(null);

  // --- ESTADOS GLOBALES ---
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState(null);
  
  // Datos Maestros
  const [sucursales, setSucursales] = useState([]);
  const [listaProductos, setListaProductos] = useState([]);
  const [mapaCategorias, setMapaCategorias] = useState({});
  
  // Estados del Formulario Superior
  const [sucursalSeleccionada, setSucursalSeleccionada] = useState('');
  const [busquedaProdForm, setBusquedaProdForm] = useState('');
  const [resultadosAutocomplete, setResultadosAutocomplete] = useState([]);
  const [productoSeleccionadoId, setProductoSeleccionadoId] = useState(null);
  const [cantidadInput, setCantidadInput] = useState('');
  const [modoEdicion, setModoEdicion] = useState(false);
  const factorEmpaqueSeleccionado = 1; // Standby
  
  // Estados del Inventario Inferior
  const [inventarioSucursal, setInventarioSucursal] = useState([]);
  const [busquedaInventario, setBusquedaInventario] = useState('');

  // --- 1. INICIALIZACIÓN ---
  useEffect(() => {
    inicializarModulo();
  }, []);

  const inicializarModulo = async () => {
    setLoading(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No hay sesión activa.');

      const idTokenResult = await currentUser.getIdTokenResult(true);
      const cId = idTokenResult.claims.companyId;
      if (!cId) throw new Error('Empresa no asignada.');
      setCompanyId(cId);

      const headersOpts = { 'Content-Type': 'application/json' };

      // Consultamos Productos y Categorías (Añadí sucursales suponiendo la ruta en tu backend)
      const [resProd, resCat, resSuc] = await Promise.all([
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/${cId}`, { headers: headersOpts }),
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/categorias/${cId}`, { headers: headersOpts }),
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/sucursales/${cId}`, { headers: headersOpts }).catch(() => null)
      ]);
      
      const dataProd = await resProd.json();
      
      // Mapeo de categorías para acceso rápido
      if (resCat.ok) {
        const dataCat = await resCat.json();
        const mapa = {};
        dataCat.forEach(c => { mapa[c.id || c.categoria_id] = c.nombre; });
        setMapaCategorias(mapa);
      }

      // Procesar productos locales
      const prodsLimpios = dataProd.filter(p => p.status !== -1).map(p => {
        let d = {};
        try { d = typeof p.datos_json === 'string' ? JSON.parse(p.datos_json) : (p.datos_json || {}); } catch(e){}
        
        // 🔥 PLAN B: Extraemos el stock global directamente por si el VPS no tiene la ruta de sucursales
        const stockAprox = p.cantidad_real ?? p.stock ?? d.stock_actual ?? d.stock ?? 0;
        
        return {
          id: p.producto_ID || p.id,
          nombre: p.nombre || d.nombre || "Sin nombre",
          categoria: p.categoria_id || d.categoria || p.categoria || "",
          unidad: p.unit || d.unit || "UN",
          codigo: p.codigo || d.codigo || "",
          stock_sucursal: stockAprox // Lo guardamos temporalmente aquí
        };
      });

      setListaProductos(prodsLimpios);

      // Cargar Sucursales (Simulado o real si tu ruta responde)
      if (resSuc && resSuc.ok) {
        const dataSuc = await resSuc.json();
        setSucursales(dataSuc.map(s => ({ label: s.nombre, value: s.id })));
      } else {
        // Fallback de seguridad si no tienes la ruta de sucursales lista aún
        setSucursales([{ label: "Sucursal Principal", value: "SUC-01" }]);
      }

    } catch (error) {
      Alert.alert('Error de Inicialización', error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- 2. CARGAR STOCK POR SUCURSAL ---
  useEffect(() => {
    if (sucursalSeleccionada && companyId) {
      cargarInventarioDeSucursal();
    }
  }, [sucursalSeleccionada]);

  const cargarInventarioDeSucursal = async () => {
    setLoading(true);
    try {
      const queryParams = `sucursalId=${encodeURIComponent(sucursalSeleccionada)}&companyId=${encodeURIComponent(companyId)}`;
      const response = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/stock?${queryParams}`);
      
      // 🛡️ Si el VPS no tiene la ruta, no lanzamos error, usamos el Plan B silenciosamente
      if (!response.ok) {
          console.warn("Ruta de stock por sucursal no encontrada en VPS. Usando stock general.");
          setInventarioSucursal([...listaProductos].sort((a, b) => a.nombre.localeCompare(b.nombre)));
          setLoading(false);
          return;
      }
      
      const stockCentral = await response.json();

      if (!Array.isArray(stockCentral)) throw new Error("Formato inválido del servidor");

      const inventarioFinal = listaProductos.map(prod => {
        const prodIdStr = String(prod.id).trim();
        const servidorData = stockCentral.find(s => String(s.producto_id).trim() === prodIdStr);
        // Si el servidor específico responde, lo usamos, si no, usamos el Plan B
        const stockEncontrado = servidorData ? (servidorData.cantidad_real ?? servidorData.stock ?? 0) : prod.stock_sucursal;
        
        return { ...prod, stock_sucursal: stockEncontrado };
      });

      inventarioFinal.sort((a, b) => {
          return (a.nombre || "").localeCompare((b.nombre || ""), undefined, { numeric: true, sensitivity: 'base' });
      });

      setInventarioSucursal(inventarioFinal);
    } catch (error) {
      console.warn("⚠️ Fallback activado por error de red:", error.message);
      // Fallback de seguridad visual para no dejar la tabla en cero
      setInventarioSucursal([...listaProductos].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    } finally {
      setLoading(false);
    }
  };

  const seleccionarProductoAutocomplete = (prod) => {
    setProductoSeleccionadoId(prod.id);
    setBusquedaProdForm(prod.nombre);
    setResultadosAutocomplete([]);
    Keyboard.dismiss();
  };

  const handleBusquedaProductoForm = (texto) => {
    setBusquedaProdForm(texto);
    if (texto.length < 2) {
      setResultadosAutocomplete([]);
      return;
    }
    
    // Limpiamos acentos y pasamos a minúsculas
    const query = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    
    const filtrados = listaProductos.filter(p => {
      const nombreLimpio = String(p.nombre || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const codigoLimpio = String(p.codigo || '').toLowerCase();
      return nombreLimpio.includes(query) || codigoLimpio.includes(query);
    }).slice(0, 10); // Límite de 10 resultados para no saturar la memoria móvil
    
    setResultadosAutocomplete(filtrados);
  };

  // --- 4. REGISTRAR ENTRADA ---
  const handleRegistrarEntrada = async () => {
    if (!sucursalSeleccionada) return Alert.alert("Atención", "Debes seleccionar una sucursal primero.");
    if (!productoSeleccionadoId) return Alert.alert("Atención", "Debes buscar y seleccionar un producto.");
    if (!cantidadInput || isNaN(cantidadInput)) return Alert.alert("Atención", "Ingresa una cantidad válida.");

    const tipoOperacion = modoEdicion ? 'FIJAR' : 'SUMAR';
    const cantidadTotal = parseFloat(cantidadInput) * factorEmpaqueSeleccionado;

    try {
      const datosEntrada = {
        sucursalId: sucursalSeleccionada,
        companyId: companyId,
        items: [
          {
            id: productoSeleccionadoId,
            cantidad: cantidadTotal,
            operacion: tipoOperacion
          }
        ]
      };

      // Se eliminó el código de Electron que se había colado aquí
      // Hacemos el POST directo para registrar la entrada
      const response = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/registrar-entrada`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datosEntrada)
      });

      const resultado = await response.json();

      if (response.ok && (resultado.success || resultado.exito)) {
        Alert.alert("Éxito", `Stock procesado correctamente (${tipoOperacion})`);
        limpiarFormulario();
        cargarInventarioDeSucursal(); // Esto actualiza la vista inferior automáticamente
      } else {
        throw new Error(resultado.error || "Operación rechazada");
      }
    } catch (error) {
      Alert.alert("Error", error.message);
    }
  };

  const limpiarFormulario = () => {
    setBusquedaProdForm('');
    setCantidadInput('');
    setProductoSeleccionadoId(null);
    setModoEdicion(false);
  };

  const prepararEdicionStock = (prod) => {
    setProductoSeleccionadoId(prod.id);
    setBusquedaProdForm(prod.nombre);
    setCantidadInput(prod.stock_sucursal.toString());
    setModoEdicion(true);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  const inventarioFiltrado = inventarioSucursal.filter(item => 
    String(item.nombre || '').toLowerCase().includes(busquedaInventario.toLowerCase()) || 
    String(item.codigo || '').toLowerCase().includes(busquedaInventario.toLowerCase())
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />
      
      {/* CABECERA (Siempre visible) */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <MaterialIcons name="arrow-back" size={28} color="#ffffff" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Entrada de Inventario / Stock</Text>
          <Text style={styles.headerSubtitle}>Conexión directa en la nube</Text>
        </View>
      </View>

      {/* EFECTO DE CARGA GLOBAL */}
      {loading && !sucursalSeleccionada && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.loadingText}>Descargando stock...</Text>
        </View>
      )}

     {/* CUERPO PRINCIPAL */}
      {!loading || sucursalSeleccionada ? (
        <ScrollView ref={scrollViewRef} style={styles.bodyContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="always">
          
          {/* SECCIÓN FORMULARIO */}
          <View style={styles.formSection}>
            <Text style={styles.label}>Sucursal de Destino:</Text>
            <CustomDropdown
              placeholder={loading ? "Cargando sucursales..." : "Seleccione sucursal"}
              selectedValue={sucursalSeleccionada}
              onValueChange={setSucursalSeleccionada}
              options={sucursales}
            />

            <View style={styles.row}>
              {/* 🔥 Z-Index y Elevation al máximo para que Android no ignore los toques */}
              <View style={[styles.flex1, { zIndex: 9999, elevation: 9999 }]}>
                <Text style={styles.label}>Producto a Añadir:</Text>
                <TextInput 
                  style={styles.input}
                  placeholder="Buscar producto..."
                  value={busquedaProdForm}
                  onChangeText={handleBusquedaProductoForm}
                  onFocus={() => { if(modoEdicion) limpiarFormulario(); }}
                />
                
                {/* Autocomplete Flotante protegido con ScrollView y keyboardShouldPersistTaps */}
                {resultadosAutocomplete.length > 0 && (
                  <View style={styles.autocompleteContainer}>
                    <ScrollView keyboardShouldPersistTaps="always" nestedScrollEnabled={true} style={{ maxHeight: 200 }}>
                      {resultadosAutocomplete.map((p, idx) => (
                        <TouchableOpacity key={idx} style={styles.autocompleteItem} onPress={() => seleccionarProductoAutocomplete(p)}>
                          <Text style={styles.autocompleteTextBold}>{p.nombre}</Text>
                          <Text style={styles.autocompleteTextSmall}>Cód: {p.codigo || 'N/A'}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>

              <View style={styles.flex1}>
                <Text style={styles.label}>Und. Empaque:</Text>
                <CustomDropdown
                  placeholder="En desarrollo..."
                  selectedValue={null}
                  onValueChange={() => {}}
                  options={[]}
                  disabled={true}
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.flex1}>
                <Text style={styles.label}>Cantidad a sumar:</Text>
                <TextInput 
                  style={styles.input}
                  placeholder="Ej: 10"
                  keyboardType="numeric"
                  value={cantidadInput}
                  onChangeText={setCantidadInput}
                />
              </View>
            </View>

            {/* BOTÓN Y STOCK TOTAL EN LA MISMA FILA */}
            <View style={[styles.row, { alignItems: 'center' }]}>
              <View style={styles.flex1}>
                <TouchableOpacity 
                  style={[styles.btnSubmit, modoEdicion ? {backgroundColor: '#f59e0b'} : {backgroundColor: '#2563eb'}]}
                  onPress={handleRegistrarEntrada}
                >
                  <Text style={styles.btnSubmitText}>
                    {modoEdicion ? 'Actualizar / Fijar' : 'Registrar Entrada'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.flex1}>
                <Text style={styles.label}>Stock Total a Sumar:</Text>
                <TextInput 
                  style={[styles.input, { backgroundColor: '#f8fafc', fontWeight: 'bold', color: '#1e293b', marginBottom: 0 }]}
                  value={cantidadInput ? (parseFloat(cantidadInput) * factorEmpaqueSeleccionado).toString() : '0'}
                  editable={false}
                />
              </View>
            </View>
          </View>

          {/* DIVISOR */}
          <View style={styles.divider} />

          {/* SECCIÓN INVENTARIO ACTUAL */}
          <View style={styles.inventorySection}>
            <Text style={styles.sectionTitle}>Inventario Actual (Sucursal)</Text>
            
            <View style={styles.searchContainer}>
              <MaterialIcons name="search" size={22} color="#94a3b8" />
              <TextInput 
                style={styles.searchInput}
                placeholder={sucursalSeleccionada ? "Buscar en inventario..." : "Selecciona sucursal primero"}
                value={busquedaInventario}
                onChangeText={setBusquedaInventario}
                editable={!!sucursalSeleccionada}
              />
            </View>

            {loading && sucursalSeleccionada ? (
               <ActivityIndicator size="small" color="#2563eb" style={{marginTop: 20}} />
            ) : !sucursalSeleccionada ? (
              <View style={styles.emptyContainer}>
                <MaterialIcons name="store" size={50} color="#cbd5e1" />
                <Text style={styles.emptyText}>Selecciona una sucursal para ver el stock</Text>
              </View>
            ) : inventarioFiltrado.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No hay coincidencias.</Text>
              </View>
            ) : (
              inventarioFiltrado.map((item, index) => {
                const nombreCat = mapaCategorias[item.categoria] || item.categoria || 'General';
                return (
                  <View key={index} style={styles.productCard}>
                    <View style={styles.cardHeader}>
                      <View style={styles.productInfo}>
                        <Text style={styles.productName}>{item.nombre.toUpperCase()}</Text>
                        <Text style={styles.productCode}>Cód: {item.codigo} | Cat: {nombreCat} | Und: {item.unidad}</Text>
                      </View>
                      <View style={styles.productPriceBox}>
                        <Text style={[styles.productStock, { fontSize: 18, color: '#2563eb' }]}>{item.stock_sucursal}</Text>
                        <Text style={styles.currency}>Stock</Text>
                      </View>
                    </View>
                    <View style={styles.actionPanel}>
                      <TouchableOpacity style={styles.btnEdit} onPress={() => prepararEdicionStock(item)}>
                        <Text style={styles.btnText}>EDITAR</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )
              })
            )}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  header: {
    backgroundColor: '#1d4ed8',
    paddingTop: 60,
    paddingBottom: 25, 
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 6,
    zIndex: 20, // Mayor z-index para la cabecera
  },
  backButton: { marginRight: 15 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#ffffff' },
  headerSubtitle: { fontSize: 12, color: '#bfdbfe' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#6b7280', fontSize: 14, fontWeight: 'bold' },
  
  bodyContainer: { flex: 1, paddingHorizontal: 15, paddingTop: 15 },
  
  // Estilos del Formulario
  formSection: { paddingBottom: 15, zIndex: 10 },
  row: { flexDirection: 'row', gap: 10, marginBottom: 15 },
  flex1: { flex: 1 },
  label: { fontWeight: 'bold', marginBottom: 6, color: '#475569', fontSize: 13, marginLeft: 2 },
  input: { 
    backgroundColor: '#fff', 
    padding: 12, 
    borderRadius: 8, 
    borderWidth: 1, 
    borderColor: '#cbd5e1', 
    color: '#334155', 
    fontSize: 14,
    height: 48 
  },
  btnSubmit: {
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    height: 48,
    marginTop: 20 // Alinea visualmente con el input de la derecha
  },
  btnSubmitText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  
  // Autocomplete
  autocompleteContainer: {
    position: 'absolute',
    top: 75,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    zIndex: 9999,
  },
  autocompleteItem: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  autocompleteTextBold: { fontWeight: 'bold', color: '#1e293b', fontSize: 14 },
  autocompleteTextSmall: { color: '#64748b', fontSize: 11, marginTop: 2 },

  divider: { height: 1, backgroundColor: '#cbd5e1', marginVertical: 20 },

  // Sección Inventario Inferior
  inventorySection: { paddingBottom: 40 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 15, textAlign: 'center' },
  
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 15,
    height: 50,
    elevation: 2,
    marginBottom: 15,
  },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 14 },
  emptyContainer: { alignItems: 'center', marginTop: 30 },
  emptyText: { marginTop: 10, color: '#94a3b8', fontSize: 14, fontWeight: 'bold' },

  // Tarjetas de Producto
  productCard: {
    backgroundColor: '#ffffff',
    padding: 15,
    borderRadius: 12,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#3b82f6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  productInfo: { flex: 1, paddingRight: 10 },
  productName: { fontSize: 14, fontWeight: 'bold', color: '#1f2937', marginBottom: 4 },
  productCode: { fontSize: 11, color: '#6b7280', fontWeight: '500' },
  productPriceBox: { alignItems: 'flex-end', justifyContent: 'center' },
  productStock: { fontSize: 16, fontWeight: '900' },
  currency: { fontSize: 11, color: '#6b7280', fontWeight: 'bold' },
  
  actionPanel: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    alignItems: 'flex-end'
  },
  btnEdit: { backgroundColor: '#f59e0b', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 6 },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },

  // Dropdown Custom
  customDropdownButton: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    backgroundColor: '#fff', 
    borderWidth: 1, 
    borderColor: '#cbd5e1', 
    borderRadius: 8, 
    padding: 12,
    height: 48
  },
  customDropdownList: { 
    position: 'absolute',
    top: 50, // Ajustado al alto del botón para que no lo tape
    left: 0,
    right: 0,
    backgroundColor: '#fff', 
    borderWidth: 1, 
    borderColor: '#cbd5e1', 
    borderRadius: 8, 
    elevation: 10, // Fuerza la superposición en Android
    zIndex: 9999,  // Fuerza la superposición en iOS
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
  },
  customDropdownItem: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingVertical: 12, 
    paddingHorizontal: 15, 
    borderBottomWidth: 1, 
    borderBottomColor: '#f1f5f9' 
  },
  customDropdownItemText: { fontSize: 14, color: '#334155' }
});