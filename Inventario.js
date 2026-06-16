import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  StatusBar, 
  FlatList,
  ActivityIndicator,
  Alert,
  TextInput,
  ScrollView,
  Image,
  Animated
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';
import * as ImagePicker from 'expo-image-picker';

const SERVIDOR_XEON_URL = 'http://68.168.218.147:4010';

// --- NUEVO COMPONENTE: MENÚ DESPLEGABLE PERSONALIZADO ---
const CustomDropdown = ({ selectedValue, onValueChange, options, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find(opt => opt.value === selectedValue);

  return (
    <View style={{ marginBottom: 15 }}>
      <TouchableOpacity 
        style={styles.customDropdownButton} 
        onPress={() => setIsOpen(!isOpen)}
        activeOpacity={0.8}
      >
        <Text style={{ color: selectedOption ? '#334155' : '#94a3b8', fontSize: 15 }}>
          {selectedOption ? selectedOption.label : placeholder}
        </Text>
        <MaterialIcons name={isOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={24} color="#64748b" />
      </TouchableOpacity>
      
      {isOpen && (
        <View style={styles.customDropdownList}>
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
        </View>
      )}
    </View>
  );
};

export default function Inventario({ onBack }) {
  // HOOKS
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]); 
  const [filteredProductos, setFilteredProductos] = useState([]); 
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(''); 
  const [selectedProductId, setSelectedProductId] = useState(null); 
  const [isEditing, setIsEditing] = useState(false); 
  const [editingData, setEditingData] = useState(null);
  
  // NUEVO: Estados para el botón flotante (FAB) y Añadir
  const [isAdding, setIsAdding] = useState(false);
  const [isFabOpen, setIsFabOpen] = useState(false);
  const fabAnimation = useRef(new Animated.Value(0)).current;
  
  // NUEVO: Pestañas de filtrado de estados
  const [activeStatusTab, setActiveStatusTab] = useState('habilitados');
  
  // Hook para saber en qué pestaña de precio estamos (p1, p2 o p3)
  const [activeTier, setActiveTier] = useState('p1');

  useEffect(() => {
    cargarInventarioServidor();
  }, []);

  // EFECTO REACTIVO PARA BÚSQUEDA Y PESTAÑAS
  useEffect(() => {
    const applyFilters = () => {
      const filtered = productos.filter(p => {
        // 1. Extraemos el status de forma segura
        let status = p.status !== undefined ? p.status : 1;
        if (p.datos_json) {
          try {
            const d = typeof p.datos_json === 'string' ? JSON.parse(p.datos_json) : p.datos_json;
            if (d.status !== undefined) status = d.status;
          } catch(e) {}
        }

        // 2. Evaluamos en qué pestaña de la interfaz encaja
        const isDeshabilitado = status === 0 || status === '0' || status === false;
        
        if (activeStatusTab === 'habilitados' && isDeshabilitado) return false;
        if (activeStatusTab === 'deshabilitados' && !isDeshabilitado) return false;

        // 3. Evaluamos la barra de búsqueda de texto
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const matchName = (p.nombre || '').toLowerCase().includes(q);
          const matchCode = (p.codigo || '').toLowerCase().includes(q);
          return matchName || matchCode;
        }

        return true;
      });
      
      setFilteredProductos(filtered);
    };

    applyFilters();
  }, [productos, searchQuery, activeStatusTab]);

  const handleSearch = (text) => {
    setSearchQuery(text);
  };

  const cargarInventarioServidor = async () => {
    setLoading(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No hay sesión activa.');

      const idTokenResult = await currentUser.getIdTokenResult(true);
      const companyId = idTokenResult.claims.companyId;

      if (!companyId) throw new Error('Empresa no asignada.');

      const headersOpts = {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15'
      };

      const [resProd, resCat] = await Promise.all([
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/${companyId}`, { headers: headersOpts }),
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/categorias/${companyId}`, { headers: headersOpts })
      ]);
      
      if (!resProd.ok) throw new Error(`Error descargando inventario: ${resProd.status}`);
      
      const dataProd = await resProd.json();
      let dataCat = [];
      if (resCat.ok) {
        dataCat = await resCat.json();
      }

      // 🔥 FILTRO DE PAPELERA: Ignorar los productos con status -1 (Eliminados)
      const productosValidos = dataProd.filter(p => {
        let status = p.status;
        if (status === undefined && p.datos_json) {
          try {
            const d = typeof p.datos_json === 'string' ? JSON.parse(p.datos_json) : p.datos_json;
            status = d.status;
          } catch(e) {}
        }
        // Descarta solo los -1
        return status !== -1;
      });

      const productosOrdenados = productosValidos.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

      setCategorias(dataCat);
      setProductos(productosOrdenados);
      // setFilteredProductos ya se maneja en el useEffect
      
    } catch (error) {
      console.log("Aviso:", error.message);
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- NUEVA LÓGICA: HABILITAR / DESHABILITAR ---
  const handleToggleStatus = (idUnico, currentStatus, itemCompleto) => {
    const isCurrentlyDisabled = currentStatus === 0 || currentStatus === '0' || currentStatus === false;
    const actionText = isCurrentlyDisabled ? "Habilitar" : "Deshabilitar";
    const targetStatus = isCurrentlyDisabled ? 1 : 0;

    Alert.alert(
      `${actionText} Producto`,
      `¿Deseas ${actionText.toLowerCase()} este producto en el servidor?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: `Sí, ${actionText}`,
          style: isCurrentlyDisabled ? "default" : "destructive",
          onPress: async () => {
            try {
              const auth = getAuth();
              const currentUser = auth.currentUser;
              const idTokenResult = await currentUser.getIdTokenResult(true);
              const companyId = idTokenResult.claims.companyId;

              const payload = {
                ...itemCompleto,
                producto_ID: idUnico,
                id: idUnico,
                empresa_ID: companyId,
                company_id: companyId,
                status: targetStatus,
                fecha_modificacion: new Date().toISOString()
              };

              const response = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/sincronizar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
              });

              if (!response.ok) throw new Error("Fallo en la sincronización.");

              Alert.alert("Éxito", `Producto ${isCurrentlyDisabled ? 'Habilitado' : 'Deshabilitado'} correctamente.`);
              setSelectedProductId(null);
              cargarInventarioServidor(); // Recargamos para reflejar cambios

            } catch (error) {
              Alert.alert("Error de conexión", `No se pudo ${actionText.toLowerCase()} el producto.`);
            }
          }
        }
      ]
    );
  };

  const renderProducto = useCallback(({ item }) => {
    const idUnico = (
      item.producto_ID || 
      item.id || 
      item._id || 
      (item.datos_json && typeof item.datos_json === 'object' ? item.datos_json.id : null) || 
      'id-' + Math.random().toString(36).substr(2, 9)
    ).toString();

    const isSelected = selectedProductId === idUnico;
    
    let d = {};
    if (item.datos_json) {
      try { 
        d = typeof item.datos_json === 'string' ? JSON.parse(item.datos_json) : item.datos_json; 
      } catch (e) { console.warn("Error parseando JSON"); }
    }

    const nombre = item.nombre || d.nombre || 'Producto sin nombre';
    const codigo = item.codigo || d.codigo || '---';
    const categoriaRealId = item.categoria_id || d.categoria || item.categoria || '';
    const unidad = item.unit || d.unit || item.unidad || 'UN';
    const pCompra = parseFloat(item.precio_compra || d.precio_compra || d.costo || 0).toFixed(2);
    const pVenta = parseFloat(item.precio_venta || d.precio_venta || item.precio || 0).toFixed(2);
    const porcentaje = parseFloat(item.porcentaje_ganancia || d.porcentaje_ganancia || 0).toFixed(2);
    const iva = item.tipo_alicuota || d.tipo_alicuota || '16';
    const stock = d.stock_actual !== undefined ? d.stock_actual : '--';
    const moneda = item.moneda || d.currency || 'USD';
    
    // Obtenemos el status exacto para saber qué botón renderizar
    let currentStatus = item.status !== undefined ? item.status : 1;
    if (d.status !== undefined) currentStatus = d.status;
    const isDeshabilitado = currentStatus === 0 || currentStatus === '0' || currentStatus === false;

    const catObj = categorias.find(c => (c.categoria_id || c.id) === categoriaRealId);
    const nombreCategoriaVisual = catObj ? catObj.nombre : (categoriaRealId || 'Sin Cat.');

    let preciosMulti = item.precios_json || d.precios || null;
    if (typeof preciosMulti === 'string') {
      try { preciosMulti = JSON.parse(preciosMulti); } catch(e){}
    }
    if (!preciosMulti || !preciosMulti.p1) {
      preciosMulti = {
        p1: { compra: pCompra, porcentaje: porcentaje, venta: pVenta },
        p2: { compra: pCompra, porcentaje: 0, venta: 0 },
        p3: { compra: pCompra, porcentaje: 0, venta: 0 }
      };
    }

    return (
      <TouchableOpacity 
        style={[styles.productCard, isSelected && styles.productCardSelected]} 
        activeOpacity={0.9}
        onPress={() => setSelectedProductId(isSelected ? null : idUnico)}
      >
        <View style={styles.cardHeader}>
          <View style={styles.productInfo}>
            <Text style={[styles.productName, isSelected && { color: '#1e293b' }]}>
              {nombre.toUpperCase()} {isDeshabilitado && '(DESHABILITADO)'}
            </Text>
            <Text style={styles.productCode}>Cód: {codigo} | Cat: {nombreCategoriaVisual} | Unidad: {unidad}</Text>
          </View>
          <View style={styles.productPriceBox}>
            <Text style={styles.productPrice}>{pVenta} <Text style={styles.currency}>{moneda}</Text></Text>
            <Text style={styles.productStock}>Stock: {stock}</Text>
          </View>
        </View>

        {isSelected && (
          <View style={styles.actionPanel}>
            <TouchableOpacity 
              style={styles.btnEdit} 
              onPress={() => {
                setEditingData({
                  id: idUnico,
                  nombre: nombre,
                  categoria: categoriaRealId,
                  codigo: codigo,
                  moneda: moneda,
                  iva: iva.toString(),
                  unidad: unidad,
                  imagen: item.imagen || d.imagen || null,
                  precios: preciosMulti,
                  status: currentStatus
                });
                setActiveTier('p1'); 
                setIsEditing(true);
              }}
            >
              <Text style={styles.btnText}>Editar</Text>
            </TouchableOpacity>

            {/* BOTÓN REACTIVO DE HABILITAR / DESHABILITAR */}
            <TouchableOpacity 
              style={[styles.btnDisable, isDeshabilitado && { backgroundColor: '#10b981' }]} 
              onPress={() => handleToggleStatus(idUnico, currentStatus, item)}
            >
              <Text style={styles.btnText}>{isDeshabilitado ? "Habilitar" : "Deshabilitar"}</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.btnDelete} 
              onPress={() => handleEliminarPermanente(idUnico, nombre, item)}
            >
              <Text style={styles.btnText}>Eliminar</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  }, [selectedProductId, categorias]);

  // --- FUNCIONES DE CÁLCULO Y GESTIÓN DE EDICIÓN ---
  const handlePriceChange = (field, value) => {
    let newPrecios = JSON.parse(JSON.stringify(editingData.precios));
    newPrecios[activeTier][field] = value;

    if (field === 'compra' || field === 'porcentaje') {
      let c = parseFloat(newPrecios[activeTier].compra) || 0;
      let p = parseFloat(newPrecios[activeTier].porcentaje) || 0;
      newPrecios[activeTier].venta = (c * (1 + (p / 100))).toFixed(2);
    }

    if (activeTier === 'p1' && field === 'compra') {
      newPrecios.p2.compra = value;
      newPrecios.p3.compra = value;
      
      let c = parseFloat(value) || 0;
      let p2_p = parseFloat(newPrecios.p2.porcentaje) || 0;
      newPrecios.p2.venta = (c * (1 + (p2_p / 100))).toFixed(2);
      
      let p3_p = parseFloat(newPrecios.p3.porcentaje) || 0;
      newPrecios.p3.venta = (c * (1 + (p3_p / 100))).toFixed(2);
    }

    setEditingData({ ...editingData, precios: newPrecios });
  };

  const handleGuardarCambios = async () => {
    // Validación como en el HTML: Nombre y Precio (P1) son obligatorios
    const p1Venta = parseFloat(editingData.precios?.p1?.venta) || 0;
    const p1Compra = parseFloat(editingData.precios?.p1?.compra) || 0;
    const p1Porcentaje = parseFloat(editingData.precios?.p1?.porcentaje) || 0;

    if (!editingData.nombre || p1Venta <= 0) {
      Alert.alert("Faltan datos", "Faltan campos obligatorios: Nombre o Precio de Venta (Precio 1)");
      return;
    }

    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      const idTokenResult = await currentUser.getIdTokenResult(true);
      const companyId = idTokenResult.claims.companyId;

      const gananciaReal = p1Venta - p1Compra;

      // 🧠 MIGRACIÓN AL MODELO DE DATOS HTML (ROBUSTO)
      const payload = {
        // Datos base
        nombre: editingData.nombre,
        categoria: editingData.categoria || "Sin Cat.",
        codigo: editingData.codigo,
        moneda: editingData.moneda,
        currency: editingData.moneda,
        tipo_alicuota: parseInt(editingData.iva) || 16,
        unit: editingData.unidad,
        precios: editingData.precios, // Envío completo del objeto Multi-Nivel
        
        // Datos planos rápidos para la tabla
        precio_venta: p1Venta,
        precio: p1Venta,
        precio_compra: p1Compra,
        porcentaje_ganancia: p1Porcentaje,
        ganancia: gananciaReal,
        imagen: editingData.imagen || "",

        // Identificadores y redundancias de seguridad (Refuerzo Xeon)
        id: editingData.id,
        producto_ID: editingData.id,
        company_id: companyId,
        empresa_ID: companyId,
        branch_id: 'principal', 
        producto_codigo: editingData.codigo, 
        producto_nombre: editingData.nombre,
        status: editingData.status !== undefined ? editingData.status : 1,
        fecha_modificacion: new Date().toISOString()
      };

      const response = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/sincronizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error("El servidor Maestro rechazó los cambios.");
      }

      Alert.alert("Éxito", `Producto ${isAdding ? 'añadido' : 'actualizado'} correctamente en la nube.`);
      setIsEditing(false);
      setIsAdding(false);
      cargarInventarioServidor(); 

    } catch (error) {
      Alert.alert("Error al Guardar", error.message);
    }
  };

  const handleEliminarPermanente = (idUnico, nombre, itemCompleto) => {
    Alert.alert(
      "¡Eliminar Producto!",
      `¿Está seguro que desea ELIMINAR el producto "${nombre}"?\n\nEl producto desaparecerá inmediatamente y será destruido por completo de la base de datos en 30 días.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, Eliminar",
          style: "destructive", 
          onPress: async () => {
            try {
              const auth = getAuth();
              const currentUser = auth.currentUser;
              const idTokenResult = await currentUser.getIdTokenResult(true);
              const companyId = idTokenResult.claims.companyId;

              const payload = {
                ...itemCompleto,
                producto_ID: idUnico,
                id: idUnico,
                empresa_ID: companyId,
                company_id: companyId,
                status: -1, 
                fecha_modificacion: new Date().toISOString()
              };

              const response = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/sincronizar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
              });

              if (!response.ok) throw new Error("Fallo al eliminar en la nube");

              Alert.alert("Éxito", "🗑️ Producto movido a la papelera (Se autodestruirá en 30 días).");
              setSelectedProductId(null); 
              cargarInventarioServidor(); 
            } catch (error) {
              Alert.alert("Error de conexión", "No se pudo eliminar el producto. Verifica tu conexión.");
            }
          }
        }
      ]
    );
  };

  const toggleFab = () => {
    const toValue = isFabOpen ? 0 : 1;
    Animated.timing(fabAnimation, {
      toValue,
      duration: 300,
      useNativeDriver: true,
    }).start();
    setIsFabOpen(!isFabOpen);
  };

  const rotation = fabAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-45deg'] // Rota hacia la izquierda para formar la 'x'
  });

  const handleAbrirAñadir = () => {
    if (isFabOpen) toggleFab(); // Retraer el menú de la cruz si está abierto
    setEditingData({
      id: 'prod-' + Math.random().toString(36).substr(2, 9), // Generamos ID temporal
      nombre: '',
      categoria: '',
      codigo: '',
      moneda: 'USD',
      iva: '16',
      unidad: 'UN',
      imagen: null,
      precios: {
        p1: { compra: '', porcentaje: '', venta: '' },
        p2: { compra: '', porcentaje: '', venta: '' },
        p3: { compra: '', porcentaje: '', venta: '' }
      },
      status: 1
    });
    setActiveTier('p1');
    setIsAdding(true);
    setIsEditing(false);
  };

  // --- FUNCIONES DE CÁMARA Y GALERÍA ---
  const handleImagePress = () => {
    Alert.alert(
      "Opciones de Imagen",
      "¿Desde dónde deseas obtener la foto?",
      [
        { text: "Tomar Foto", onPress: tomarFoto },
        { text: "Galería", onPress: seleccionarDeGaleria },
        { text: "Cancelar", style: "cancel" }
      ]
    );
  };

  const tomarFoto = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissionResult.granted) return Alert.alert("Permiso denegado", "Necesitas dar permiso a la cámara.");

    let result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true
    });

    if (!result.canceled && result.assets[0].base64) {
      setEditingData({ ...editingData, imagen: `data:image/jpeg;base64,${result.assets[0].base64}` });
    }
  };

  const seleccionarDeGaleria = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true
    });

    if (!result.canceled && result.assets[0].base64) {
      setEditingData({ ...editingData, imagen: `data:image/jpeg;base64,${result.assets[0].base64}` });
    }
  };

  // --- VISTA DE EDICIÓN ---
  if ((isEditing || isAdding) && editingData) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />
        <View style={styles.header}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {isAdding ? 'Añadir Nuevo Producto' : `Editando: ${editingData.nombre}`}
          </Text>
        </View>
        
        <ScrollView contentContainerStyle={styles.formContent} showsVerticalScrollIndicator={false}>
          
          <TouchableOpacity style={styles.imageBox} onPress={handleImagePress} activeOpacity={0.8}>
            {editingData.imagen ? (
              <Image source={{ uri: editingData.imagen }} style={styles.imagePreview} />
            ) : (
              <View style={styles.imagePlaceholder}>
                <MaterialIcons name="add-a-photo" size={50} color="#94a3b8" />
                <Text style={[styles.label, {color: '#94a3b8', marginTop: 10}]}>Tocar para añadir/cambiar foto</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.tabsContainer}>
             <TouchableOpacity style={[styles.tab, activeTier === 'p1' && styles.tabActive]} onPress={() => setActiveTier('p1')}>
                 <Text style={[styles.tabText, activeTier === 'p1' && styles.tabTextActive]}>Precio 1</Text>
             </TouchableOpacity>
             <TouchableOpacity style={[styles.tab, activeTier === 'p2' && styles.tabActive]} onPress={() => setActiveTier('p2')}>
                 <Text style={[styles.tabText, activeTier === 'p2' && styles.tabTextActive]}>Precio 2</Text>
             </TouchableOpacity>
             <TouchableOpacity style={[styles.tab, activeTier === 'p3' && styles.tabActive]} onPress={() => setActiveTier('p3')}>
                 <Text style={[styles.tabText, activeTier === 'p3' && styles.tabTextActive]}>Precio 3</Text>
             </TouchableOpacity>
          </View>

          <View style={styles.tierSection}>
            <View style={styles.row}>
              <View style={{flex: 1}}>
                <Text style={styles.label}>Costo (Compra)</Text>
                <TextInput 
                  style={styles.input} 
                  placeholder="0.00" 
                  value={editingData.precios[activeTier].compra?.toString() || ''} 
                  onChangeText={(val) => handlePriceChange('compra', val)} 
                  keyboardType="numeric" 
                />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.label}>Ganancia %</Text>
                <TextInput 
                  style={styles.input} 
                  placeholder="30" 
                  value={editingData.precios[activeTier].porcentaje?.toString() || ''} 
                  onChangeText={(val) => handlePriceChange('porcentaje', val)} 
                  keyboardType="numeric" 
                />
              </View>
            </View>

            <Text style={styles.label}>Base Imponible (Venta {activeTier.toUpperCase()})</Text>
            <TextInput 
              style={[styles.input, {backgroundColor: '#f8fafc', fontWeight: 'bold'}]} 
              placeholder="0.00" 
              value={editingData.precios[activeTier].venta?.toString() || ''} 
              editable={false} 
            />
          </View>

          <Text style={styles.label}>Nombre del Producto</Text>
          <TextInput style={styles.input} placeholder="Ej: Arroz" value={editingData.nombre} onChangeText={(val) => setEditingData({...editingData, nombre: val})} />
          
          <Text style={styles.label}>Código de Barras</Text>
          <TextInput style={styles.input} placeholder="Código" value={editingData.codigo} onChangeText={(val) => setEditingData({...editingData, codigo: val})} />

          <Text style={styles.label}>Categoría</Text>
          <CustomDropdown
            placeholder="Selecciona una categoría..."
            selectedValue={editingData.categoria}
            onValueChange={(itemValue) => setEditingData({...editingData, categoria: itemValue})}
            options={categorias.map(cat => ({ label: cat.nombre, value: cat.categoria_id || cat.id }))}
          />

          <View style={styles.row}>
            <View style={{flex: 1}}>
              <Text style={styles.label}>Moneda</Text>
              <CustomDropdown
                placeholder="Moneda"
                selectedValue={editingData.moneda}
                onValueChange={(itemValue) => setEditingData({...editingData, moneda: itemValue})}
                options={[
                  { label: 'Bolívares (BS)', value: 'BS' },
                  { label: 'Dólares (USD)', value: 'USD' }
                ]}
              />
            </View>

            <View style={{flex: 1}}>
              <Text style={styles.label}>IVA (%)</Text>
              <CustomDropdown
                placeholder="IVA"
                selectedValue={editingData.iva}
                onValueChange={(itemValue) => setEditingData({...editingData, iva: itemValue})}
                options={[
                  { label: '16% (G)', value: '16' },
                  { label: '0% (E)', value: '0' },
                  { label: '8% (R)', value: '8' },
                  { label: '31% (A)', value: '31' }
                ]}
              />
            </View>
          </View>

          <Text style={styles.label}>Unidad de Venta</Text>
          <CustomDropdown
            placeholder="Unidad de medida"
            selectedValue={editingData.unidad}
            onValueChange={(itemValue) => setEditingData({...editingData, unidad: itemValue})}
            options={[
              { label: 'Unidad (UN)', value: 'UN' },
              { label: 'Kilogramos (KG)', value: 'KG' },
              { label: 'Gramos (G)', value: 'G' },
              { label: 'Litros (L)', value: 'L' },
              { label: 'Metros (M)', value: 'M' }
            ]}
          />
          
          <View style={styles.buttonRow}>
            <TouchableOpacity style={[styles.btn, {backgroundColor: '#dc3545'}]} onPress={() => { setIsEditing(false); setIsAdding(false); }}>
              <Text style={styles.btnText}>Cancelar</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={[styles.btn, {backgroundColor: '#28a745'}]} onPress={handleGuardarCambios}>
              <Text style={styles.btnText}>{isAdding ? 'Guardar' : 'Guardar Cambios'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // --- VISTA DE LISTA PRINCIPAL ---
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />
      
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <MaterialIcons name="arrow-back" size={28} color="#ffffff" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Inventario / Productos</Text>
          <Text style={styles.headerSubtitle}>Conexión directa en la nube</Text>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <MaterialIcons name="search" size={22} color="#94a3b8" />
        <TextInput 
          style={styles.searchInput}
          placeholder="Buscar producto..."
          value={searchQuery}
          onChangeText={handleSearch}
        />
      </View>

      {/* PESTAÑAS DE HABILITADOS / DESHABILITADOS */}
      <View style={styles.filterTabsContainer}>
        <TouchableOpacity 
          style={[styles.filterTab, activeStatusTab === 'habilitados' && styles.filterTabActive]}
          onPress={() => setActiveStatusTab('habilitados')}
        >
          <Text style={[styles.filterTabText, activeStatusTab === 'habilitados' && styles.filterTabTextActive]}>Habilitados</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.filterTab, activeStatusTab === 'deshabilitados' && styles.filterTabActive]}
          onPress={() => setActiveStatusTab('deshabilitados')}
        >
          <Text style={[styles.filterTabText, activeStatusTab === 'deshabilitados' && styles.filterTabTextActive]}>Deshabilitados</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.listContainer}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#2563eb" />
            <Text style={styles.loadingText}>Descargando datos...</Text>
          </View>
        ) : filteredProductos.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="inventory" size={60} color="#cbd5e1" />
            <Text style={styles.emptyText}>
              {activeStatusTab === 'deshabilitados' 
                ? "No hay productos deshabilitados." 
                : "No hay productos disponibles."}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredProductos}
            keyExtractor={(item, index) => (item.producto_ID || item.id || index).toString()}
            renderItem={renderProducto}
            contentContainerStyle={styles.flatListContent}
            showsVerticalScrollIndicator={false}
            extraData={selectedProductId} 
          />
        )}
      </View>

      {/* --- NUEVO BOTÓN FLOTANTE (FAB) --- */}
      {!isEditing && !isAdding && (
        <View style={styles.fabContainer}>
          {isFabOpen && (
            <Animated.View style={[styles.fabOptionContainer, { opacity: fabAnimation }]}>
              <Text style={styles.fabOptionText}>Añadir nuevo producto</Text>
              <TouchableOpacity style={styles.fabOptionButton} onPress={handleAbrirAñadir} activeOpacity={0.8}>
                <MaterialIcons name="inventory" size={20} color="#1d4ed8" />
              </TouchableOpacity>
            </Animated.View>
          )}
          <TouchableOpacity onPress={toggleFab} activeOpacity={0.8}>
            <Animated.View style={[styles.fab, { transform: [{ rotate: rotation }] }]}>
              <MaterialIcons name="add" size={32} color="#ffffff" />
            </Animated.View>
          </TouchableOpacity>
        </View>
      )}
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
    zIndex: 10,
  },
  backButton: { marginRight: 15 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#ffffff' },
  headerSubtitle: { fontSize: 12, color: '#bfdbfe' },
  listContainer: { flex: 1, padding: 15, paddingTop: 10 }, 
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#6b7280', fontSize: 14, fontWeight: 'bold' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { marginTop: 10, color: '#94a3b8', fontSize: 16, fontWeight: 'bold' },
  flatListContent: { paddingBottom: 20 },
  
  productCard: {
    backgroundColor: '#ffffff',
    padding: 15,
    borderRadius: 12,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  productCardSelected: {
    backgroundColor: '#e2e8f0',
    borderLeftColor: '#ef4444',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  productInfo: { flex: 1, paddingRight: 10 },
  productName: { fontSize: 15, fontWeight: 'bold', color: '#1f2937', marginBottom: 4 },
  productCode: { fontSize: 11, color: '#6b7280', fontWeight: '500' },
  productPriceBox: { alignItems: 'flex-end', justifyContent: 'center' },
  productPrice: { fontSize: 16, fontWeight: '900', color: '#10b981' },
  currency: { fontSize: 12, color: '#6b7280', fontWeight: 'bold' },
  productStock: { fontSize: 11, color: '#3b82f6', fontWeight: 'bold', marginTop: 4 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    marginHorizontal: 15,
    marginTop: 15, // <- FIX PARA EL OVERLAP EN ANDROID (Valor Positivo)
    borderRadius: 12,
    paddingHorizontal: 15,
    height: 50,
    elevation: 4,
    zIndex: 20,
  },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 15 },
  
  // ESTILOS DE PESTAÑAS (TABS DE FILTRO)
  filterTabsContainer: {
    flexDirection: 'row',
    marginHorizontal: 15,
    marginTop: 15,
    backgroundColor: '#e2e8f0',
    borderRadius: 8,
    padding: 4,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 6,
  },
  filterTabActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  filterTabText: {
    color: '#64748b',
    fontWeight: 'bold',
    fontSize: 13,
  },
  filterTabTextActive: {
    color: '#1d4ed8',
  },

  actionPanel: {
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
    flexDirection: 'row',
    justifyContent: 'space-between', 
    gap: 8, 
  },
  btnEdit: { backgroundColor: '#f59e0b', padding: 10, borderRadius: 8, flex: 1, alignItems: 'center' },
  btnDisable: { backgroundColor: '#64748b', padding: 10, borderRadius: 8, flex: 1, alignItems: 'center' },
  btnDelete: { backgroundColor: '#dc2626', padding: 10, borderRadius: 8, flex: 1, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  formContent: { padding: 20, paddingBottom: 50 },
  imageBox: { height: 200, backgroundColor: '#e2e8f0', marginBottom: 20, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: '#cbd5e1', borderStyle: 'dashed' },
  imagePreview: { width: '100%', height: '100%', resizeMode: 'cover' },
  imagePlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  
  tabsContainer: { flexDirection: 'row', marginBottom: 15, backgroundColor: '#e2e8f0', borderRadius: 8, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 6 },
  tabActive: { backgroundColor: '#ffffff', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  tabText: { color: '#64748b', fontWeight: 'bold', fontSize: 13 },
  tabTextActive: { color: '#2563eb' },
  tierSection: { backgroundColor: '#ffffff', padding: 15, borderRadius: 12, marginBottom: 20, borderWidth: 1, borderColor: '#e2e8f0' },

  pickerContainer: { backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: '#cbd5e1', marginBottom: 15, overflow: 'hidden', justifyContent: 'center', height: 50 },

  input: { backgroundColor: '#fff', padding: 15, borderRadius: 8, marginBottom: 15, borderWidth: 1, borderColor: '#cbd5e1', color: '#334155', fontSize: 15 },
  row: { flexDirection: 'row', gap: 15 },
  buttonRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 25 },
  btn: { padding: 15, borderRadius: 10, width: '48%', alignItems: 'center', elevation: 2 },
  label: { fontWeight: 'bold', marginBottom: 8, color: '#475569', fontSize: 13, marginLeft: 2 },
  customDropdownButton: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    backgroundColor: '#fff', 
    borderWidth: 1, 
    borderColor: '#cbd5e1', 
    borderRadius: 8, 
    padding: 15 
  },
  customDropdownList: { 
    backgroundColor: '#fff', 
    borderWidth: 1, 
    borderColor: '#cbd5e1', 
    borderRadius: 8, 
    marginTop: -5, 
    paddingVertical: 5, 
    elevation: 3, 
    shadowColor: '#000', 
    shadowOffset: { width: 0, height: 2 }, 
    shadowOpacity: 0.1, 
    shadowRadius: 3 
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
  customDropdownItemText: { 
    fontSize: 15, 
    color: '#334155' 
  },
  fabContainer: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    alignItems: 'flex-end',
    zIndex: 50,
  },
  fab: {
    backgroundColor: '#1d4ed8',
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 5,
  },
  fabOptionContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  fabOptionText: {
    backgroundColor: '#ffffff',
    color: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 10,
    fontWeight: 'bold',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  fabOptionButton: {
    backgroundColor: '#ffffff',
    width: 45,
    height: 45,
    borderRadius: 22.5,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
});