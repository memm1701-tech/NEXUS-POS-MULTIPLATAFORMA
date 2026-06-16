import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, StatusBar, 
  FlatList, ActivityIndicator, Alert, TextInput, ScrollView 
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';

const SERVIDOR_XEON_URL = 'http://68.168.218.147:4010';

export default function Categorias({ onBack }) {
  const [loading, setLoading] = useState(true);
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [companyId, setCompanyId] = useState(null);

  // Estados para "Crear Categoría"
  const [newCategoryName, setNewCategoryName] = useState('');

  // Estados para "Cambio Masivo"
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState(new Set());
  const [targetCategoryId, setTargetCategoryId] = useState(null);

  useEffect(() => {
    fetchDataFromServer();
  }, []);

  const fetchDataFromServer = async () => {
    setLoading(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No hay sesión activa.');

      const idTokenResult = await currentUser.getIdTokenResult(true);
      const idEmpresa = idTokenResult.claims.companyId;
      if (!idEmpresa) throw new Error('Empresa no asignada.');
      
      setCompanyId(idEmpresa);

      const headersOpts = { 
        'Accept': 'application/json', 
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15'
      };

      // Solicitamos categorías y productos al mismo tiempo para optimizar velocidad
      const [resCat, resProd] = await Promise.all([
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/categorias/${idEmpresa}`, { headers: headersOpts }),
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/${idEmpresa}`, { headers: headersOpts })
      ]);

      if (!resCat.ok) throw new Error(`Error cargando categorías (${resCat.status})`);
      if (!resProd.ok) throw new Error(`Error cargando productos (${resProd.status})`);

      const dataCat = await resCat.json();
      const dataProd = await resProd.json();

      setCategorias(dataCat);
      setProductos(dataProd);

    } catch (error) {
      console.log("Aviso Xeon:", error.message);
      Alert.alert('Error de Conexión', error.message);
    } finally {
      setLoading(false);
    }
  };

  // --- 1. CREAR CATEGORÍA ---
  const handleCrearCategoria = async () => {
    if (!newCategoryName.trim()) {
      return Alert.alert('Aviso', 'El nombre de la categoría no puede estar vacío.');
    }

    setLoading(true);
    try {
      const newId = `CAT-${Date.now()}`;
      const payload = {
        id: newId,
        categoria_ID: newId,
        company_id: companyId,
        empresa_ID: companyId,
        nombre: newCategoryName.trim(),
        fecha_modificacion: new Date().toISOString()
      };

      const res = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/categorias/sincronizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error("El servidor rechazó la creación.");

      Alert.alert('Éxito', `Categoría "${newCategoryName}" creada.`);
      setNewCategoryName('');
      await fetchDataFromServer(); // Refrescar

    } catch (error) {
      Alert.alert('Error', error.message);
      setLoading(false);
    }
  };

  // --- 2. ELIMINAR CATEGORÍA ---
  const handleEliminarCategoria = (idCat, nombreCat) => {
    Alert.alert(
      'Cuidado',
      `¿Eliminar la categoría "${nombreCat}"?\nSe recomienda editar los productos asociados antes de eliminarla.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { 
          text: 'Sí, Eliminar', 
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              const res = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/categorias/${idCat}`, {
                method: 'DELETE'
              });
              if (!res.ok) throw new Error("No se pudo eliminar en el servidor.");
              
              Alert.alert('Éxito', 'Categoría eliminada.');
              await fetchDataFromServer();
            } catch (error) {
              Alert.alert('Error', error.message);
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  // --- 3. CAMBIO MASIVO DE CATEGORÍA ---
  const toggleSelectProduct = (prodId) => {
    const newSet = new Set(selectedProductIds);
    if (newSet.has(prodId)) newSet.delete(prodId);
    else newSet.add(prodId);
    setSelectedProductIds(newSet);
  };

  const handleCambioMasivo = async () => {
    if (selectedProductIds.size === 0) return Alert.alert('Aviso', 'Selecciona al menos un producto.');
    if (!targetCategoryId) return Alert.alert('Aviso', 'Selecciona la nueva categoría de destino.');

    setLoading(true);
    try {
      let exitos = 0;
      const arrIds = Array.from(selectedProductIds);

      // Enviamos actualización individual por cada producto seleccionado al Xeon
      for (const pId of arrIds) {
        const prodData = productos.find(p => (p.producto_ID || p.id) === pId);
        if (!prodData) continue;

        const payload = {
          ...prodData,
          categoria: targetCategoryId,
          categoria_id: targetCategoryId,
          empresa_ID: companyId,
          fecha_modificacion: new Date().toISOString()
        };

        const res = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/sincronizar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.ok) exitos++;
      }

      Alert.alert('Éxito', `${exitos} productos movidos de categoría.`);
      setSelectedProductIds(new Set());
      setTargetCategoryId(null);
      setSearchQuery('');
      await fetchDataFromServer();

    } catch (error) {
      Alert.alert('Error en Cambio Masivo', error.message);
      setLoading(false);
    }
  };

  // --- FILTROS PARA RENDERIZADO ---
  const productosFiltrados = searchQuery.trim().length > 0 
    ? productos.filter(p => {
        const d = p.datos_json && typeof p.datos_json === 'string' ? JSON.parse(p.datos_json) : (p.datos_json || {});
        const n = (p.nombre || d.nombre || '').toLowerCase();
        const c = (p.codigo || d.codigo || '').toLowerCase();
        return n.includes(searchQuery.toLowerCase()) || c.includes(searchQuery.toLowerCase());
      }).slice(0, 10) // Mostrar máximo 10 para no saturar UI
    : [];

  if (loading && categorias.length === 0) {
    return (
      <View style={[styles.container, {justifyContent: 'center', alignItems: 'center'}]}>
        <ActivityIndicator size="large" color="#1d4ed8" />
        <Text style={{marginTop: 10, color: '#64748b'}}>Descargando categorías...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />
      
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={{marginRight: 15}}>
          <MaterialIcons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Categorías</Text>
          <Text style={styles.headerSubtitle}>Gestión directa en servidor</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* TARJETA 1: CREAR CATEGORÍA */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Crear Nueva Categoría</Text>
          <TextInput 
            style={styles.input} 
            placeholder="Ej: Lácteos, Ferretería..." 
            value={newCategoryName} 
            onChangeText={setNewCategoryName} 
          />
          <TouchableOpacity 
            style={[styles.btnAction, !newCategoryName.trim() && {backgroundColor: '#94a3b8'}]} 
            disabled={!newCategoryName.trim() || loading}
            onPress={handleCrearCategoria}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Añadir Categoría</Text>}
          </TouchableOpacity>
        </View>

        {/* TARJETA 2: CAMBIO MASIVO DE PRODUCTOS */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cambio Masivo de Categoría</Text>
          
          <Text style={styles.label}>1. Buscar y seleccionar productos:</Text>
          <View style={styles.searchBox}>
            <MaterialIcons name="search" size={20} color="#94a3b8" />
            <TextInput 
              style={styles.searchInput} 
              placeholder="Nombre o código..." 
              value={searchQuery} 
              onChangeText={setSearchQuery} 
            />
          </View>
          
          {searchQuery.length > 0 && (
            <View style={styles.searchResults}>
              {productosFiltrados.map((p, index) => {
                // 🔥 SOLUCIÓN: Extracción segura del ID con un respaldo
                const id = (p.producto_ID || p.id || p._id || `temp-${index}`).toString();
                const d = p.datos_json && typeof p.datos_json === 'string' ? JSON.parse(p.datos_json) : (p.datos_json || {});
                const isSelected = selectedProductIds.has(id);
                
                return (
                  <TouchableOpacity 
                    key={id} 
                    style={[styles.searchItem, isSelected && styles.searchItemSelected]}
                    onPress={() => toggleSelectProduct(id)}
                  >
                    <View>
                      <Text style={[styles.searchItemName, isSelected && {color: '#1d4ed8'}]}>{p.nombre || d.nombre}</Text>
                      <Text style={styles.searchItemSub}>Cód: {p.codigo || d.codigo || '---'} | Actual: {p.categoria || p.categoria_id || 'Sin Cat'}</Text>
                    </View>
                    {isSelected && <MaterialIcons name="check-circle" size={20} color="#1d4ed8" />}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <Text style={[styles.label, {marginTop: 15}]}>
            Productos seleccionados: <Text style={{color: '#1d4ed8'}}>{selectedProductIds.size}</Text>
          </Text>

          <Text style={[styles.label, {marginTop: 15}]}>2. Seleccionar Categoría Destino:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginVertical: 10}}>
            {categorias.map(cat => {
              const catId = (cat.categoria_id || cat.id).toString();
              const isTarget = targetCategoryId === catId;
              return (
                <TouchableOpacity 
                  key={catId} 
                  style={[styles.chipCat, isTarget && styles.chipCatActive]}
                  onPress={() => setTargetCategoryId(catId)}
                >
                  <Text style={[styles.chipCatText, isTarget && {color: '#ffffff'}]}>{cat.nombre}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity 
            style={[styles.btnAction, {backgroundColor: '#16a34a'}, (selectedProductIds.size === 0 || !targetCategoryId) && {backgroundColor: '#94a3b8'}]} 
            disabled={selectedProductIds.size === 0 || !targetCategoryId || loading}
            onPress={handleCambioMasivo}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Aplicar Cambio a {selectedProductIds.size} Productos</Text>}
          </TouchableOpacity>
        </View>

        {/* TARJETA 3: LISTA DE CATEGORÍAS EXISTENTES */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Categorías Existentes</Text>
          {categorias.length === 0 ? (
            <Text style={{color: '#64748b', textAlign: 'center', marginVertical: 20}}>No hay categorías en el servidor.</Text>
          ) : (
            categorias.map(cat => {
              const catId = (cat.categoria_id || cat.id).toString();
              return (
                <View key={catId} style={styles.catRow}>
                  <Text style={styles.catName}>{cat.nombre}</Text>
                  <TouchableOpacity 
                    style={styles.btnIconDelete}
                    onPress={() => handleEliminarCategoria(catId, cat.nombre)}
                  >
                    <MaterialIcons name="delete-outline" size={20} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              )
            })
          )}
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  header: {
    backgroundColor: '#1d4ed8', paddingTop: 60, paddingBottom: 20, paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', borderBottomLeftRadius: 20, borderBottomRightRadius: 20,
    elevation: 6, zIndex: 10
  },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#ffffff' },
  headerSubtitle: { fontSize: 12, color: '#bfdbfe' },
  scrollContent: { padding: 15, paddingBottom: 40 },
  
  card: {
    backgroundColor: '#ffffff', padding: 20, borderRadius: 16, marginBottom: 15,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#1f2937', marginBottom: 15, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingBottom: 8 },
  label: { fontSize: 13, fontWeight: 'bold', color: '#475569', marginBottom: 5 },
  
  input: { backgroundColor: '#f8fafc', padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', color: '#334155', fontSize: 15, marginBottom: 15 },
  
  btnAction: { backgroundColor: '#2563eb', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 5 },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, height: 48 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: '#334155' },
  searchResults: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderBottomLeftRadius: 10, borderBottomRightRadius: 10, maxHeight: 180, borderTopWidth: 0 },
  searchItem: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  searchItemSelected: { backgroundColor: '#eff6ff' },
  searchItemName: { fontSize: 14, fontWeight: 'bold', color: '#334155' },
  searchItemSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  
  chipCat: { backgroundColor: '#f1f5f9', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20, marginRight: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  chipCatActive: { backgroundColor: '#1d4ed8', borderColor: '#1d4ed8' },
  chipCatText: { fontSize: 13, fontWeight: 'bold', color: '#475569' },
  
  catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  catName: { fontSize: 15, fontWeight: '600', color: '#334155', flex: 1 },
  btnIconDelete: { padding: 8, backgroundColor: '#fef2f2', borderRadius: 8 }
});