// Tabelas de medidas de REFERÊNCIA (demonstração). Troque pelas medidas reais das peças da loja.
export const SIZE_CHARTS = {
  roupa: {
    title: 'Roupas — medidas aproximadas do corpo',
    head: ['Tam.', 'Idade', 'Altura', 'Busto', 'Cintura'],
    rows: [
      ['1', '9–12 meses', '74–80 cm', '48 cm', '47 cm'],
      ['2', '1–2 anos', '86–92 cm', '52 cm', '50 cm'],
      ['4', '3–4 anos', '98–104 cm', '56 cm', '52 cm'],
      ['6', '5–6 anos', '110–116 cm', '60 cm', '54 cm'],
      ['8', '7–8 anos', '122–128 cm', '64 cm', '57 cm'],
      ['10', '9–10 anos', '134–140 cm', '69 cm', '60 cm'],
      ['12', '11–12 anos', '146–152 cm', '74 cm', '63 cm'],
    ],
  },
  calcado: {
    title: 'Calçados — comprimento do pé',
    head: ['Nº', 'Palmilha', 'Nº', 'Palmilha'],
    rows: [
      ['18', '11,5 cm', '26', '17,0 cm'], ['19', '12,2 cm', '27', '17,7 cm'], ['20', '12,9 cm', '28', '18,3 cm'],
      ['21', '13,5 cm', '29', '19,0 cm'], ['22', '14,2 cm', '30', '19,7 cm'], ['23', '14,9 cm', '31', '20,3 cm'],
      ['24', '15,5 cm', '32', '21,0 cm'], ['25', '16,3 cm', '33', '21,7 cm'],
    ],
    tip: 'Meça o pé da criança em pé, do calcanhar ao dedão, e some 1 cm de folga.',
  },
};
