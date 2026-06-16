import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  StatusBar, 
  ScrollView, 
  TextInput, 
  Alert, 
  ActivityIndicator 
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';

const XEON_API_URL = 'http://68.168.218.147:4010';
const SCRAPER_URL = 'http://68.168.218.147:3002/api/tasas';

export default function Tasa({ onBack }) {
  const [loading, setLoading] = useState(true);
  const [tasaActual, setTasaActual] = useState('0.00');
  const [nuevaTasa, setNuevaTasa] = useState('');
  const [bcvRates, setBcvRates] = useState([]);
  const [lastUpdate, setLastUpdate] = useState('');

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    setLoading(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No hay sesión activa.');

      const idTokenResult = await currentUser.getIdTokenResult(true);
      const companyId = idTokenResult.claims.companyId;
      if (!companyId) throw new Error('Empresa no asignada.');

      // 1. Cargar Tasa Actual del Servidor Xeon
      const resXeon = await fetch(`${XEON_API_URL}/api/maestro/tasa/${companyId}`);
      if (resXeon.ok) {
        const data = await resXeon.json();
        const valor = parseFloat(data.tasa || 0).toFixed(8);
        setTasaActual(valor);
        setNuevaTasa(valor);
      }

      // 2. Cargar Tasas del BCV (Scraper)
      const resScraper = await fetch(SCRAPER_URL);
      if (resScraper.ok) {
        const data = await resScraper.json();
        const rates = Object.keys(data.rates).map(key => ({
            moneda: key.toUpperCase(),
            valor: parseFloat(data.rates[key].toString().replace(',', '.')).toFixed(4)
        }));
        setBcvRates(rates);
      }
      setLastUpdate(new Date().toLocaleString());
    } catch (err) {
      console.log("Error consultando tasas:", err.message);
      Alert.alert("Aviso", "No se pudieron cargar todas las tasas del servidor.");
    } finally {
      setLoading(false);
    }
  };

  const guardarNuevaTasa = async () => {
    if (!nuevaTasa || isNaN(nuevaTasa)) {
      return Alert.alert("Aviso", "Por favor, ingresa una tasa válida.");
    }

    setLoading(true); // Ponemos a cargar mientras se guarda
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      const idTokenResult = await currentUser.getIdTokenResult(true);
      const companyId = idTokenResult.claims.companyId;

      const res = await fetch(`${XEON_API_URL}/api/maestro/tasa/sincronizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            empresa_ID: companyId,
            tasa: parseFloat(nuevaTasa),
            fecha_actualizacion: new Date().toISOString()
        })
      });

      if (!res.ok) throw new Error("El servidor rechazó los cambios.");
      Alert.alert("Éxito", "Tasa actualizada correctamente en el servidor.");
      setTasaActual(nuevaTasa);
    } catch (err) {
      Alert.alert("Error", err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />
      
      {/* HEADER: SIEMPRE VISIBLE */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <MaterialIcons name="arrow-back" size={28} color="#ffffff" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Tasa del Día (BCV)</Text>
          <Text style={styles.headerSubtitle}>Conexión directa en la nube</Text>
        </View>
      </View>

      {/* RENDERIZADO CONDICIONAL: Efecto de carga VS Contenido */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.loadingText}>Descargando tasas...</Text>
        </View>
      ) : (
        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
          
          {/* TARJETA 1: ACTUALIZAR TASA */}
          <View style={styles.card}>
              <Text style={styles.label}>Tasa USD Actual (Sistema)</Text>
              <Text style={styles.tasaValor}>{tasaActual}</Text>
              
              <TextInput 
                  style={styles.input} 
                  value={nuevaTasa} 
                  onChangeText={setNuevaTasa} 
                  keyboardType="numeric" 
                  placeholder="0.00000000"
              />
              
              <TouchableOpacity style={styles.btnSave} onPress={guardarNuevaTasa}>
                  <Text style={styles.btnText}>Guardar Nueva Tasa</Text>
              </TouchableOpacity>
          </View>

          {/* TARJETA 2: TASAS DEL SCRAPER BCV */}
          <View style={styles.card}>
              <Text style={styles.cardTitle}>Tasas BCV Actuales</Text>
              {bcvRates.map((rate, i) => (
                  <View key={i} style={styles.rateRow}>
                      <View style={{flex: 1}}>
                        <Text style={styles.rateName}>{rate.moneda}</Text>
                        <Text style={styles.rateVal}>{rate.valor}</Text>
                      </View>
                      
                      {/* BOTÓN COPIAR TASA (AHORA DISPONIBLE PARA TODAS LAS MONEDAS) */}
                      <TouchableOpacity onPress={() => setNuevaTasa(rate.valor)} style={styles.btnCopy}>
                          <MaterialIcons name="content-copy" size={18} color="#1d4ed8" style={{marginRight: 6}} />
                          <Text style={styles.btnCopyText}>Copiar Tasa</Text>
                      </TouchableOpacity>
                  </View>
              ))}
              <Text style={styles.updateTime}>Última lectura: {lastUpdate}</Text>
          </View>

          {/* TARJETA 3: AVISO LEGAL */}
          <View style={styles.disclaimer}>
              <Text style={styles.disclaimerText}>
                  • Esta información de tasas de cambio del "BANCO CENTRAL DE VENEZUELA" es totalmente legítima, ya que se obtienen los datos en tiempo real cada vez que entras en el apartado de "Tasa del Día".
              </Text>
              <Text style={styles.disclaimerText}>
                  • NO es ilegal sacar esta información directamente de su página OFICIAL, siempre y cuando se cumpla con sus "POLITICAS DE PRIVACIDAD", como se hizo en este caso.
              </Text>
          </View>

          <View style={{height: 40}} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#f3f4f6' 
  },
  header: {
    backgroundColor: '#1d4ed8',
    paddingTop: 60,
    paddingBottom: 20,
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
  
  loadingContainer: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  loadingText: { 
    marginTop: 10, 
    color: '#6b7280', 
    fontSize: 14, 
    fontWeight: 'bold' 
  },
  
  scroll: { padding: 15 },
  
  card: { 
    backgroundColor: '#fff', 
    padding: 20, 
    borderRadius: 12, 
    marginBottom: 15, 
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  cardTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 10, color: '#1f2937' },
  label: { color: '#64748b', marginBottom: 8, fontWeight: 'bold', fontSize: 13 },
  tasaValor: { fontSize: 32, fontWeight: '900', color: '#10b981', marginBottom: 15 },
  
  input: { 
    borderWidth: 1, 
    borderColor: '#cbd5e1', 
    padding: 15, 
    borderRadius: 8, 
    marginBottom: 15, 
    fontSize: 18, 
    backgroundColor: '#f8fafc',
    color: '#334155'
  },
  btnSave: { 
    backgroundColor: '#2563eb', 
    padding: 15, 
    borderRadius: 10, 
    alignItems: 'center',
    elevation: 2 
  },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  
  rateRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center',
    paddingVertical: 15, 
    borderBottomWidth: 1, 
    borderBottomColor: '#f1f5f9' 
  },
  rateName: { fontWeight: 'bold', fontSize: 15, color: '#334155' },
  rateVal: { fontFamily: 'monospace', fontSize: 16, color: '#10b981', marginTop: 4, fontWeight: 'bold' },
  
  btnCopy: { 
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff', 
    paddingHorizontal: 12, 
    paddingVertical: 8, 
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  btnCopyText: { color: '#1d4ed8', fontSize: 13, fontWeight: 'bold' },
  
  updateTime: { fontSize: 11, color: '#94a3b8', marginTop: 15, fontStyle: 'italic' },
  
  disclaimer: { 
    padding: 15, 
    backgroundColor: '#f8fafc', 
    borderRadius: 12, 
    borderWidth: 1, 
    borderColor: '#e2e8f0',
    marginTop: 5
  },
  disclaimerText: { 
    fontSize: 12, 
    color: '#475569', 
    marginBottom: 8, 
    lineHeight: 18 
  }
});