function isFilled(value) {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

function isProfileComplete(profile) {
  if (!profile) return false;
  const requiredFields = [
    'full_name',
    'gender',
    'category',
    'dob',
    'roll_10th',
    'roll_12th',
    'marks_10th',
    'marks_12th',
    'marksheet_10_url',
    'marksheet_12_url'
  ];
  return requiredFields.every((key) => isFilled(profile[key]));
}

module.exports = {
  isProfileComplete
};
